# User Signup and Session Architecture

## Goal

Allow users to create an account from `SignIn-SignUp-Modal.tsx`. The user’s name, email, and securely hashed password will be stored in MongoDB. After successful authentication, a regular user session will remain active for **7 days**.

Passwords must never be stored as plain text. They will be hashed with `bcrypt` before being saved.

## Files to create

### `lib/mongoose.ts`

Creates and reuses the Mongoose connection to MongoDB. Reusing the connection prevents the application from opening a new database connection for every API request.

### `models/User.ts`

Contains the Mongoose user schema. It stores:

- `name`
- `email`
- `password` as a bcrypt hash
- `createdAt` and `updatedAt` timestamps

The email should be unique so that one email address cannot create multiple accounts.

### `app/api/auth/signup/route.ts`

Handles the signup `POST` request. It validates the submitted fields, checks for an existing email, hashes the password with bcrypt, creates the user through the Mongoose model, and returns a response to the signup form.

### `app/api/auth/login/route.ts`

Handles the login `POST` request. It finds the user by email, compares the submitted password with the bcrypt hash, creates a session when the credentials are correct, and returns an error when they are not.

### `lib/session.ts`

Contains the session logic. It creates, reads, and clears the user session. The session should use a secure, HTTP-only cookie with a **7-day expiration**.

### `.env`

Stores server-only configuration such as:

```env
MONGODB_URI=your_mongodb_connection_string
SESSION_SECRET=your_session_secret
```

These values must not use the `NEXT_PUBLIC_` prefix because they must not be exposed to the browser.

## Existing files to reuse

### `components/SignIn-SignUp-Modal.tsx`

Provides the signup and login forms. Its submit handler will send the form data to the appropriate API route and display the success or error result.

### `app/layout.tsx`

Keeps the authentication UI available throughout the application and provides the common application layout.

### `package.json`

The project dependencies will be extended with:

- `mongoose` for MongoDB access
- `bcrypt` for password hashing and comparison
- A session utility if the selected session implementation requires one

## Signup flow

```text
User opens the sign-in/sign-up modal
              ↓
User selects “Create account”
              ↓
User submits name, email, and password
              ↓
SignIn-SignUp-Modal.tsx sends POST /api/auth/signup
              ↓
Signup route validates the submitted data
              ↓
lib/mongoose.ts connects to MongoDB
              ↓
User model checks whether the email already exists
              ↓
Password is hashed with bcrypt
              ↓
New user is saved in MongoDB
              ↓
Success response is returned to the modal
```

## Login and session flow

```text
User submits email and password
              ↓
SignIn-SignUp-Modal.tsx sends POST /api/auth/login
              ↓
Login route finds the user by email
              ↓
bcrypt compares the submitted password with the stored hash
              ↓
lib/session.ts creates an HTTP-only session cookie
              ↓
Session remains valid for 7 days
              ↓
User can access authenticated features
              ↓
After 7 days, the user must log in again
```

## Security rules

- Store only bcrypt password hashes in MongoDB.
- Never send the password hash to the browser.
- Keep `MONGODB_URI` and `SESSION_SECRET` server-only.
- Use HTTP-only cookies for sessions.
- Use secure cookies in production.
- Make the email unique and normalize it before storing it.

## Admin user listing

The admin dashboard will display users who have created Tredo accounts. The dashboard must only receive safe user information. Passwords and bcrypt hashes must never be returned to the browser.

### New file

#### `app/api/admin/users/route.ts`

Handles a `GET` request for the admin user list. It connects to MongoDB, reads users through the User model, excludes password fields, and returns the user name, email, and account creation date.

This route should later verify that the requester has an administrator session before returning any user data.

### Reused files

#### `components/UserView.tsx`

Fetches users from `/api/admin/users`, stores the response in component state, and displays the users in the admin table. It also handles loading, errors, empty results, and searching/filtering users.

#### `app/admin/users/page.tsx`

Renders the admin layout with `Sidebar` and `UserView`. The page structure can be reused without major changes.

#### `models/User.ts`

Provides the existing Mongoose User model used to read registered accounts.

#### `lib/mongoose.ts`

Provides the reusable MongoDB connection for the admin API route.

#### `.env`

Provides the existing server-only `MONGODB_URI` connection string.

### Admin user-list flow

```text
Admin opens /admin/users
              ↓
app/admin/users/page.tsx renders UserView
              ↓
UserView sends GET /api/admin/users
              ↓
Admin users API connects through lib/mongoose.ts
              ↓
API reads users through models/User.ts
              ↓
Password fields and password hashes are excluded
              ↓
Safe user data is returned
              ↓
UserView displays the users in the table
              ↓
Admin can search or filter the displayed users
```

### User data returned to the admin view

The API should return only:

- User ID
- Name
- Email
- Account creation date

It must never return:

- Plain-text passwords
- Bcrypt password hashes
- Session secrets
- Other private authentication data
