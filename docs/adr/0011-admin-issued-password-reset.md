# 0011: Password reset through an admin-issued, one-time link

## Status
Accepted

## Context
People forget passwords. The usual answer, an emailed link, needs a mail provider, which this offline project deliberately does not have. Showing a reset token to whoever asks would let anyone take over any account.

## Decision
- A reset starts with an administrator, who is already trusted to manage accounts. The admin creates a link for a named user and hands it over by another channel.
- The link carries a random 256-bit token. Only its SHA-256 hash is stored, with an expiry (one hour) and a used marker. Issuing a new link marks earlier unused ones used, so one person has at most one live link.
- Using the link sets the new password, marks the link used, and deletes all of that person's sessions, in one transaction. Both steps are audited, with the admin and the person as actors.
- The endpoint answers identically for invalid, used and expired links, hashes the new password before checking the token so timing does not separate the cases, and validates the password first so a rejected password does not consume the link. It shares the login rate limit.
- Disabled accounts can complete a reset but still cannot sign in, so re-enabling stays an explicit admin decision.

## Consequences
- Recovery needs a person with the admin role to be reachable. For a single-operator deployment that is acceptable; a hosted service would add email delivery and could keep this path as the fallback.
- The link is shown once to the admin, in the staff console, and never stored in a readable form.
- Replacing the delivery step with an email sender later changes one function and the UI button, not the token handling.
