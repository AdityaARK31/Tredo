# Save Orders Architecture

## Goal

Allow a user to provide checkout details, authenticate if necessary, and save the order in MongoDB when they click “Proceed to checkout”.

## New files needed

### `models/Order.ts`

Defines the MongoDB order schema with:

- `userId`
- Full name
- Phone number
- Email
- Address
- Cart items
- Subtotal
- Delivery fee
- Total
- Order status
- Created and updated dates

Possible order statuses include:

```text
Pending
Processing
Completed
Cancelled
```

### `app/api/orders/route.ts`

Handles order creation with `POST`.

It will:

1. Verify the user session.
2. Validate the checkout details.
3. Validate the cart items and quantities.
4. Calculate the total on the server.
5. Save the order in MongoDB.
6. Return a success or error response.

The API must get `userId` from the verified session rather than trusting a browser-provided user ID.

## Existing files to reuse

### `components/Checkout.tsx`

Manages the Full name, Number, Email, and Address fields. It checks the session, opens the sign-in modal for guests, preserves checkout details while the user signs in, sends the order request, displays notifications, and clears the cart after a successful order.

### `components/SignIn-SignUp-Modal.tsx`

Opens when a guest clicks “Proceed to checkout” without being logged in.

### `lib/session.ts`

Verifies the user’s seven-day session and identifies the authenticated user.

### `app/api/auth/session/route.ts`

Allows `Checkout.tsx` to check whether the user is currently logged in.

### `context/CartContext.tsx`

Provides the current cart items and allows the cart to be cleared after a successful order.

### `lib/mongoose.ts`

Provides the reusable MongoDB connection for the orders API.

### `.env`

Provides the existing server-only `MONGODB_URI`.

### `app/cart/page.tsx`

Already renders `Checkout.tsx`, so no major structural change is needed.

## Order submission flow

```text
User fills in checkout details
          ↓
User clicks “Proceed to checkout”
          ↓
Checkout checks /api/auth/session
          ↓
Is the user logged in?
       ↙              ↘
     No                Yes
      ↓                 ↓
Open SignIn-       Validate checkout fields
SignUp-Modal             ↓
      ↓            Collect cart items
User signs in            ↓
      ↓            Send POST /api/orders
Checkout continues       ↓
                   Verify session
                         ↓
                   Calculate total
                         ↓
                   Save order in MongoDB
                         ↓
                   Show success message
                         ↓
                   Clear cart
```

## Database flow

```text
Checkout.tsx
    ↓
POST /api/orders
    ↓
lib/session.ts identifies the user
    ↓
lib/mongoose.ts connects to MongoDB
    ↓
models/Order.ts creates the order
    ↓
Order is saved with:
- User ID
- Customer details
- Cart items
- Total amount
- Order status
```

## Security rules

- The order API must verify the user session.
- The API must get the user ID from the verified session cookie.
- The server must recalculate product prices and totals.
- The browser must not be trusted for the final order total.
- Empty or invalid checkout fields must be rejected.

## Showing saved orders in the admin dashboard

The existing `app/api/orders/route.ts` also handles:

```text
GET /api/orders
```

The GET method reads orders from MongoDB through `models/Order.ts`, sorts them newest first, and returns safe admin table data:

- Order ID
- Customer name
- Customer email
- Total
- Item count
- Order status
- Creation date

### Admin order-list flow

```text
Admin opens /admin/orders
          ↓
app/admin/orders/page.tsx renders Orders
          ↓
Orders sends GET /api/orders
          ↓
Orders API connects through lib/mongoose.ts
          ↓
API reads orders through models/Order.ts
          ↓
Orders are sorted newest first
          ↓
Safe order information is returned
          ↓
Orders displays the data in the admin table
          ↓
Admin can search by order, customer, email, or status
```
