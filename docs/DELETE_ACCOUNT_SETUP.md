# Account deletion deployment

The app's **Opções → Excluir conta** calls a privileged Edge Function named `delete-account`. It needs to be deployed once before the button can complete deletion. No new SQL migration, SMTP provider or client secret is needed.

## Deploy in the Supabase dashboard

1. Open the existing RPG Deck project → **Edge Functions → Deploy a new function → Via Editor**.
2. Name the function exactly **delete-account**.
3. Replace the entire `index.ts` contents with the contents of `supabase/functions/delete-account/index.ts` in this repository. This is one self-contained file; copy the source text, not a screenshot or a file path.
4. Keep **Verify JWT** enabled. The function also checks the user against the live Auth API and verifies the current password server-side.
5. Click **Deploy function**. Supabase provides the server's project URL and keys through its environment. The code supports current key dictionaries and legacy default variables. Never put the admin key in Expo or an `EXPO_PUBLIC_` variable.
6. Reload RPG Deck and test only with a disposable development account whose data you intend to delete.

The function was prepared locally but not deployed by the agent. No authenticated CLI/connector was available; browser control stopped because it could not reliably determine the active browser URL. No real account was deleted during verification.

## What deletion does

- Requires a signed-in user token, their current password and the exact confirmation word `EXCLUIR`.
- Resolves the target ID/email from the live Supabase Auth response. Request-supplied owner IDs, email addresses and profile metadata never authorize deletion.
- Verifies the password using an isolated, nonpersistent client and closes that temporary verification session.
- Removes all photos under that user's UUID folder in the private `character-portraits` bucket, including original images, thumbnails, profile photos and old versions. Re-lists page zero after removal, including nested folders, to avoid skipping objects.
- Revokes refresh sessions globally, then hard-deletes the Auth user. The existing `on delete cascade` foreign keys remove the account's `characters` and `system_presets` rows.
- On confirmed success, clears that account's deck/import-backup and profile-image cache on this device and signs out locally. Shared local image blobs remain because guest/other caches may reference them. Guest characters, guest profile, theme and other accounts are preserved.

Storage deletion and Auth deletion are not a single transaction. On failure, the server never reports success; some images may already be gone. Users can retry, signing back in if necessary. If a connection is lost after the server commits, the app may be unable to confirm the result; verify whether the account still exists before retrying. Photos owned by this user in unrelated Storage buckets must also be handled separately if future features add any; Supabase can reject Auth deletion while owned objects remain.

Existing access JWTs can remain cryptographically valid until expiry even after refresh sessions are revoked. This app's foreign keys prevent new character/preset rows for a deleted user, and the deletion endpoint's live Auth lookup rejects deleted users. Configure an appropriate JWT lifetime for the project. Offline copies on other devices cannot be erased remotely; users should clear/sign out on those devices. This is account deletion, not a remote device wipe.

## Verification

Automated checks use fake Auth/Storage clients and test missing JWTs, missing confirmation, incorrect passwords, forged target IDs, nested/paginated image removal, Storage failures, partial failures and account-scoped local cleanup. The UI tests cover confirmation gating, cancellation, failed requests and the personalized Ficha greeting. Real deployment and a destructive end-to-end test with a disposable account remain manual steps.

Official references: [Dashboard deployment](https://supabase.com/docs/guides/functions/quickstart-dashboard), [user deletion and Storage restrictions](https://supabase.com/docs/guides/auth/managing-user-data#deleting-users), [Edge Function secrets](https://supabase.com/docs/guides/functions/secrets).

Local verification: 95 tests passed. App lint/typecheck and the Edge Function's strict TypeScript check against the installed Supabase SDK passed. Android/iOS/web exports succeeded in `.expo/account-options-export`, using temporary files on H:. No real accounts, passwords or cloud files were changed during tests. The function has not been deployed, and a real destructive test remains pending on a disposable account after deployment.
