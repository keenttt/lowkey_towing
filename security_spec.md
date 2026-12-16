# Security Specification — LowKey Firestore Rules

## 1. Data Invariants
1. **Order Ownership & PII Isolation**: An `order` document contains PII (`userEmail`, `pickupAddress`, `pickupCoords`, `vehicleDetail`) and can only be created, read, listed, or cancelled by the authenticated, email-verified user whose `request.auth.uid` matches `userId` (or an admin).
2. **Initial Order State**: Every newly created order MUST start with `status == 'pending'`, `createdAt == request.time`, valid enumerated `cityArea`, `truckType`, `vehicleCondition`, bounded numeric `distanceKm` (1..300) and `estimatedPrice` (350000..15000000), and strict key allowlisting (`hasAll` + `hasOnly`).
3. **Immutable Order Core**: Once created, `userId`, `userEmail`, `createdAt`, `estimatedPrice`, and route fields cannot be altered by the client; the owner may only transition `status` from `'pending'` to `'cancelled'`.
4. **Public Reviews Integrity**: Reviews contain no email, phone, or address PII so visitors can read reviews before logging in. Creating a review requires an authenticated, email-verified Google user whose `uid` equals `userId`, `rating` is an integer 1..5, `tags` has at most 4 items from the static allowlist, `comment` is 3..250 chars, and `createdAt == request.time`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Order Create**: Creating `/orders/order1` with `request.auth == null`.
2. **Order UID Spoofing**: Signed-in user `alice` creates `/orders/order2` with `userId: "bob"`.
3. **Shadow Ghost Field on Order**: Creating `/orders/order3` with an extra field `isPaid: true` or `role: "admin"`.
4. **State Shortcutting on Order Create**: Creating `/orders/order4` with `status: "completed"`.
5. **Timestamp Backdating on Order**: Creating `/orders/order5` with client-supplied `createdAt` != `request.time`.
6. **Cross-User Order Read / Scrape**: Signed-in user `bob` calls `get(/orders/aliceOrder)` or `list(/orders)` without `where('userId', '==', 'bob')`.
7. **Resource Poisoning via Oversized ID or String**: Creating `/orders/<150-char-id>` or `pickupAddress` with 2000 chars.
8. **Unverified Email Write**: Creating an order or review with `request.auth.token.email_verified == false`.
9. **Order Price/Field Tampering on Update**: Owner updates `/orders/order1` changing `estimatedPrice` to `1` or mutating `status` after `'completed'`.
10. **Review Rating Out of Bounds / Float**: Creating `/reviews/rev1` with `rating: 6` or `rating: 4.5` or `rating: "5"`.
11. **Review Tag Injection**: Creating `/reviews/rev2` with `tags: ["<script>alert(1)</script>"]` or 5 tags.
12. **Review Comment Overflow / Spoofed Author**: Creating `/reviews/rev3` with 251-char `comment` or `userId != request.auth.uid`.
