# Security Specification — Pravaah Prep

## 1. Data Invariants
1. Every document lives under `/users/{userId}` and is accessible strictly by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. No PII (`email`, `phone`, `address`) is stored in Firestore profiles; user profile reads are owner-only (`get` only, no `list`).
3. Every subcollection document (`studyTasks`, `studyLogs`, `quizAttempts`, `chatMessages`) requires the parent `/users/{userId}` profile document to exist on create (`exists(...)`) and stores an immutable `ownerId == request.auth.uid`.
4. All document IDs are validated with `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) on single-doc operations (`get`, `create`, `update`, `delete`).
5. All `create` timestamps must equal `request.time`; `update` timestamps (`updatedAt`) must equal `request.time`; `createdAt` is immutable.
6. Updates follow strict action-based allowlists via `incoming().diff(existing()).affectedKeys().hasOnly([...])` wrapped inside `isValid[Entity](incoming())`.
7. Completed `studyTasks` cannot be modified to revert or overwrite immutable properties (`status` transition locked to owner actions).
8. `quizAttempts`, `studyLogs`, and `chatMessages` are immutable audit/history records (create/read/delete only; no update tampering).
9. `options` on `quizAttempts` is strictly constrained to length 4 with each element validated as string <= 300 chars.
10. All `allow list` rules explicitly enforce `isOwner(userId) && resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-user profile read**: User B attempts `get /users/userA` -> DENIED.
2. **Cross-user list scrape**: User B attempts `list /users/userA/studyTasks` -> DENIED.
3. **Unverified email write**: Token with `email_verified: false` creates a `studyTask` -> DENIED.
4. **Shadow/Ghost field injection**: Create `studyTask` with extra `isAdmin: true` -> DENIED.
5. **Owner spoofing**: User A creates `studyLog` with `ownerId: "userB"` -> DENIED.
6. **ID Poisoning**: Create `studyTask` with 200-char ID or invalid characters (`../x`) -> DENIED.
7. **Timestamp forgery**: Create `studyLog` with past/future `createdAt` instead of `request.time` -> DENIED.
8. **Size exhaustion**: Create `chatMessage` with `text` > 4000 chars -> DENIED.
9. **Array poisoning**: Create `quizAttempt` with `options` of size 2 or 50, or non-string element -> DENIED.
10. **Immutable field mutation**: Update `studyTask` changing `ownerId` or `createdAt` -> DENIED.
11. **Orphaned subcollection write**: Create `studyTask` when `/users/{userId}` does not exist -> DENIED.
12. **Quiz tampering**: Attempt `update` on an existing `quizAttempt` to flip `isCorrect: true` -> DENIED.
