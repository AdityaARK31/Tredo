# Listings Visibility Architecture

## Goal

Allow the admin to control whether a product appears in `Listings.tsx` by marking it active or disabled.

Disabled products will remain in MongoDB and can be activated again later. They will simply be hidden from the active product listings.

## Product status

### `models/Product.ts`

Add an `isActive` boolean field to the product schema:

```text
isActive: boolean
```

New products should default to disabled:

```text
isActive: false
```

Products will appear in the customer-facing listings only after an admin activates them.

## API changes

### `app/api/products/route.ts`

Reuse the existing product API route for visibility management:

- `GET /api/products?active=true` returns only active products.
- `PATCH /api/products` updates a product’s active state.
- `DELETE /api/products` continues deleting products permanently.

The PATCH request will include:

```text
id
isActive
```

Examples:

```text
PATCH { id, isActive: true }
PATCH { id, isActive: false }
```

## Existing files to update

### `components/Stocks.tsx`

The existing Active and Disable buttons will become functional:

- Active sets `isActive` to `true`.
- Disable sets `isActive` to `false`.
- A success or error toast is displayed.
- The stock row updates immediately after a successful request.

### `components/Listings.tsx`

Fetches products using:

```text
GET /api/products?active=true
```

Only active products will be displayed in the listings view.

### `components/AddProductModal.tsx`

New products will be saved with `isActive: false` by default through the product API.

## Files to reuse

- `lib/mongoose.ts` for the MongoDB connection
- `app/admin/stock/page.tsx` for the stock page layout
- `app/admin/listings/page.tsx` for the listings page layout
- `components/Sidebar.tsx` for admin navigation
- `components/Dashboard.tsx` for the admin dashboard
- `components/ToastProvider.tsx` for notifications

## Flow

```text
Admin opens the Stock page
          ↓
Admin clicks Active or Disable
          ↓
Stocks sends PATCH /api/products
          ↓
Product isActive value is updated in MongoDB
          ↓
Admin opens the Listings page
          ↓
Listings requests GET /api/products?active=true
          ↓
Only active products are returned
          ↓
Active products are displayed
```

## Visibility rules

```text
isActive: true
    ↓
Product appears in Listings.tsx

isActive: false
    ↓
Product is hidden from Listings.tsx
```

Disabling a product must not delete it. The product remains in the database and can be activated again later.
