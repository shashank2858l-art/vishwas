# Local admin face verification

Express starts a single Python 3.11+ worker. YuNet detects one face and its landmarks, MiniFASNet V2 checks each capture, and SFace INT8 aligns and embeds it. One inference runs at a time. Three fresh captures follow server-issued prompts. The server reveals the order of the two turns one prompt at a time and binds the challenge to the five-minute password session. The challenge itself expires after 90 seconds.

The SFace cosine threshold starts at OpenCV's published 0.363 value. MiniFASNet uses the upstream V2 convention of an 80 × 80 BGR crop with up to 2.7× context, float32 pixel values in the original range, and three logits with class 1 representing live. The supplied ONNX file has no preprocessing or label metadata. Device and sample validation is required before relying on either classifier for production access.

The supplied YuNet graph declares float32 `input [1,3,640,640]` and 12 classification, box, objectness, and landmark outputs across strides 8, 16, and 32. OpenCV's YuNet wrapper handles the detector's input sizing and decoding. SFace declares `data [1,3,112,112]` to `fc1 [1,128]`. MiniFASNet declares `input [batch,3,80,80]` to `output [batch,3]`. See the [OpenCV SFace reference](https://github.com/opencv/opencv_zoo/blob/main/models/face_recognition_sface/sface.py) and [MiniFASNet preprocessing](https://github.com/minivision-ai/Silent-Face-Anti-Spoofing/blob/master/src/data_io/functional.py).

## Windows localhost

1. From the backend directory, install the Node and Python dependencies.

   ```powershell
   npm ci
   py -3.12 -m venv .venv
   .venv/Scripts/python.exe -m pip install -r face/requirements.txt
   ```

2. Start a new local Supabase stack with Docker running. The separate work directory keeps these commands off any linked hosted project and lets you apply the base schema before the additive migration.

   ```powershell
   $faceLocalStack = Join-Path $env:TEMP 'vishwas-face-supabase'
   New-Item -ItemType Directory -Force $faceLocalStack
   npx --yes supabase@3.4.0 init --workdir $faceLocalStack
   npx --yes supabase@3.4.0 start --workdir $faceLocalStack
   npx --yes supabase@3.4.0 db query --workdir $faceLocalStack --file (Resolve-Path 'supabase/deploy.sql')
   npx --yes supabase@3.4.0 db query --workdir $faceLocalStack --file (Resolve-Path 'supabase/migrations/20261128151247_local_admin_face.sql')
   npx --yes supabase@3.4.0 db query --workdir $faceLocalStack --file (Resolve-Path 'supabase/migrations/20261128160609_admin_face_replacement.sql')
   ```

   Apply each migration once, in order. On an existing database, apply only the missing migrations.

3. In the terminal used to start Express, set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` from the **local** stack output. Set `JWT_SECRET` and `FACE_ENCRYPTION_KEY` independently. A key can be generated with `node -p "require('node:crypto').randomBytes(32).toString('base64')"`. Keep the same encryption key across restarts if retaining your enrollment. Set `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` to seed a new local admin if needed, then run `npm start`.

4. In another terminal with the same local Supabase connection settings, issue a code for the administrator. Enrollment and replacement codes are 10 digits and expire after 24 hours. Keep leading zeros. Recovery and deletion codes are 32 characters and expire after seven days. Each code works once for its specified purpose. Keep the printed code private.

   ```powershell
   node src/jobs/issue-admin-face-code.js admin@vishwas.com enroll
   node src/jobs/issue-admin-face-code.js admin@vishwas.com login
   ```

   For deletion, issue a separate `delete` code and use **Recovery and biometric settings** after password sign-in. Deleting the template invalidates earlier admin sessions. Generate an enrollment code again if the administrator later consents to re-enroll.

   To change the enrolled person, issue a `replace` code for that administrator. After entering the administrator password, select **Replace Enrolled Face** on the verification page. The new person must consent and complete all camera captures. A successful replacement invalidates previous admin sessions and codes issued for the previous face version.

   ```powershell
   node src/jobs/issue-admin-face-code.js admin@vishwas.com replace
   ```

5. Run the frontend from its directory with `NEXT_PUBLIC_API_URL=http://localhost:5000/api` set in the shell and `npm run dev`. Select admin sign-in at `http://localhost:3000/login`. Use the enrollment code and consent checkbox, then follow the camera prompts. Use the independent login code if the camera or the model is unavailable.

On Linux, create the virtual environment with `python3 -m venv .venv` and use `.venv/bin/python`. The server locates that environment automatically. Set `FACE_PYTHON` or `FACE_MODEL_DIR` for non-default paths.

## API

| Method and path under `/api/auth` | Body and behavior |
| --- | --- |
| POST `/admin-login-step1` | `email`, `password`. Returns a short-lived `tempToken` and `requiresFaceEnrollment`. |
| POST `/admin-face-challenge` | `tempToken`, `purpose` (`verify`, `enroll`, or `replace`), and `consent: true` for enrollment or replacement. Returns `challengeId`, `direction`, and `completed`. |
| POST `/admin-face-frame` | `tempToken`, `challengeId`, `faceImage` as a base64 JPEG data URL, up to 200 KiB decoded and 640 pixels per side. Returns the next prompt or `completed: true`. Rejected captures return a message and may include `errors.code`. |
| POST `/admin-register-face` | `tempToken`, `challengeId`, `consent: true`, and a one-time 10-digit `code` for the challenge's enrollment or replacement purpose. Returns a new password-stage token for verification. |
| POST `/admin-login-step2` | `tempToken`, `challengeId`. Requires a completed verification challenge and returns the app session. |
| POST `/admin-recovery-login` | `tempToken`, one-time login `code`. Returns an app session independently of the models. |
| DELETE `/admin-face` | `tempToken`, one-time deletion `code`. Deletes the enrolled template and revokes existing admin sessions. |

The migration adds two service-role-only tables with row-level security and an atomic code redemption function. An enrollment uses AES-256-GCM with the owner and template version bound to the ciphertext. Original captures are processed in memory. Luxand identities cannot be transferred into SFace templates without compatible embeddings, so existing administrators must re-enroll or use a provisioned recovery code. The migration preserves their user accounts.

## Verification and Render

```powershell
node --test test/face-auth.test.js
.venv/Scripts/python.exe -m unittest discover -s test -p face_worker_test.py
```

The challenge checks pose and consistent identity, and rejects repeated JPEGs and identical decoded pixels within five minutes. Its limited pose vocabulary and replay cache do not establish protection against modified recordings or virtual cameras. Lighting, blur, visibility, similarity, and presentation-attack thresholds need consented data for calibration.

On Windows, 150 runs of all three model calls on synthetic pixel arrays measured 34.7 ms median, 37.8 ms p95, and 5.16 CPU seconds across 5.22 wall seconds. Python peaked at 75.8 MiB working set. A separate loaded Express process measured 87.9 MiB RSS. Forty repeated blank JPEGs took 7.1 ms median and 8.4 ms p95 through decode, detection, and worker IPC. An eight-request burst processed one and returned HTTP 429 for the other seven.

The Dockerfile includes the CPU-only worker and all three local models. It holds outstanding challenges in memory, so use a single backend instance. A restart invalidates unfinished challenges. Templates and one-time code digests reside in Supabase. Before a future cutover, apply the additive migration and provision enrollment and recovery codes for existing admins from a trusted terminal. The issuer accepts a hosted project only with an explicit `--target=<SUPABASE_URL>` matching the configured URL. Set a persistent encryption key in the backend environment. Validate the Linux build, full-process memory, and capture latency at 0.1 CPU. The Windows measurements do not represent Render's CPU limits.
