# Publishing on Microsoft Edge Add-ons — what Karim has to click

Microsoft's store is free for individuals: no registration fee. Everything below is done from his own account.

## 1. Register at Partner Center (free, about 5 minutes)
1. Go to https://partner.microsoft.com/dashboard.
2. Sign in with his GitHub account (the "Sign in with GitHub" option) or with the Microsoft account he prefers.
3. Accept the developer agreement.
4. Open Account settings, then the "Microsoft Edge program" section, and enroll as an individual. This is free; there is no fee and no card is asked for.
5. He needs to be 18 or over, and the legal name and address he enters must be his own. Identity checks here are his to complete.

## 2. Create the submission
1. In Partner Center, go to the Edge program, then "Create new extension".
2. Upload `dist/cf-debug-kit-1.1.0-edge.zip` from the repository. It contains manifest.json at the root, content.js, style.css and the three icons, and nothing else.
3. Wait for the package to be validated. Manifest V3 is supported by Edge, so no manifest change is needed.

## 3. Fill the listing
Copy the fields from `store/edge/listing.md`:
- Display name: CF Debug Kit
- Short description (the 104-character line)
- Detailed description (the block under "Detailed description")
- Category: Developer tools
- Search terms: the seven listed
- Language: English (United States)
- Single purpose statement: the paragraph in the file
- Assets: `store/edge/assets/store-logo-300x300.png`, `store/edge/assets/promo-440x280.png`, and the three screenshots in `store/screenshots/`

## 4. Privacy
Copy from `store/edge/privacy-answers.md`:
- Data collection: none, for every category
- Permission justification: the host permission paragraph
- Privacy policy URL: https://github.com/KarimAlkabily/cf-debug-kit/blob/main/PRIVACY.md

## 5. Certification notes
Paste `store/edge/certification-notes.md` into the notes for certification field. It explains what to test and what the extension never does, which is what speeds review up.

## 6. Submit
1. Review the submission, then click "Publish".
2. Microsoft's review usually takes one to seven days for a small extension.
3. If a reviewer asks a question, only the account owner can answer it. The extension's behaviour is documented in the repo, so the answer is usually a link to the certification notes.

## What is not needed
- No payment. Edge Add-ons does not charge individual developers.
- No changes to the code or the manifest for Edge: the package is the same one that runs in Chrome.
