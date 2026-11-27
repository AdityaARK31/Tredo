# Product Reviews Architecture

## Goal

Allow users to submit a review for a product. Guests must sign in or create an account before their review can be saved. Authenticated reviews will be stored in MongoDB and connected to both the product and the user who submitted them.

## New files needed

### `models/Review.ts`

Defines the Mongoose review schema with:

- `productSlug`
- `userId`
- `userName`
- `comment`
- `createdAt`
- `updatedAt`

Each review is connected to the product and the authenticated user.

### `app/api/reviews/route.ts`

Handles review API requests.

The `POST` method will:

1. Read the product slug and comment.
2. Check the logged-in session.
3. Reject unauthenticated requests.
4. Validate the comment.
5. Save the review in MongoDB.

The same route will also handle `GET` requests to load saved reviews. It can return reviews for a specific product or, when used by the admin review view, return the complete review list.

## Existing files to reuse

### `components/UserReview.tsx`

Checks whether the user is logged in, opens `SignIn-SignUp-Modal.tsx` for guests, submits reviews for authenticated users, and displays success or error messages.

### `components/SignIn-SignUp-Modal.tsx`

Opens when a guest tries to submit a review. After successful authentication, the user can continue with the review submission.

### `lib/session.ts`

Verifies the seven-day user session and identifies the authenticated user.

### `lib/mongoose.ts`

Provides the MongoDB connection for the review API route.

### `models/User.ts`

Identifies the user who submitted the review.

### `app/products/[slug]/page.tsx`

Passes the product slug and product name to `UserReview` so the review is saved against the correct product.

### `package.json`

No new package is required. Mongoose and bcrypt are already installed in the project.

### `components/Admin-Review.tsx`

Fetches saved reviews from `/api/reviews`, stores them in component state, and displays them in the admin review table. It also handles loading, errors, empty results, and searching by user, email, product, or comment.

## Review submission flow

```text
User writes a review
          ↓
User clicks “Submit review”
          ↓
UserReview checks /api/auth/session
          ↓
Is the user logged in?
       ↙              ↘
     No                Yes
      ↓                 ↓
Open SignIn-       Send POST /api/reviews
SignUp-Modal             ↓
                        Verify session
                           ↓
                    Validate comment
                           ↓
                    Save review in MongoDB
                           ↓
                    Show success notification
```

## Database flow

```text
UserReview
    ↓
POST /api/reviews
    ↓
lib/session.ts identifies the user
    ↓
lib/mongoose.ts connects to MongoDB
    ↓
models/Review.ts saves the review
    ↓
Review is connected to:
- Product slug
- User ID
- User name
- Comment
- Creation date
```

## Admin review-list flow

```text
Admin opens /admin/reviews
              ↓
app/admin/reviews/page.tsx renders Admin-Review
              ↓
Admin-Review sends GET /api/reviews
              ↓
The existing reviews route connects through lib/mongoose.ts
              ↓
The route reads reviews through models/Review.ts
              ↓
Saved review information is returned
              ↓
Admin-Review displays the reviews in the table
              ↓
Admin can search the reviews
```

The project does not need a separate `app/api/admin/reviews/route.ts` file for this feature. The existing `app/api/reviews/route.ts` will support both:

- `POST /api/reviews` for saving a review
- `GET /api/reviews` for reading reviews

## Security rules

- The review API must verify the session before saving a review.
- The API must never trust a `userId` sent by the browser.
- The user ID must always come from the verified session cookie.
- Empty or invalid comments must be rejected.
- Review data should be validated on the server.
