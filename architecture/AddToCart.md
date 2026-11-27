# Add to Cart Architecture

## Goal

When a user clicks the cart icon on a product card, that product is added to the cart and appears on `/cart`. Cart contents must remain available after refreshing the page or reopening the browser.

## Flow

```text
Product cart icon
      ↓
addToCart(product)
      ↓
CartContext updates cart state
      ↓
localStorage saves the cart
      ↓
/cart renders Checkout
```

## Files and responsibilities

### `context/CartContext.tsx`

The central cart store for the application.

- Keeps the current cart products in React state.
- Provides `addToCart()` for product cards.
- Provides the cart data to any component through `useCart()`.
- Loads saved cart data from `localStorage` when the app starts.
- Saves updated cart data to `localStorage` whenever the cart changes.
- Accesses `localStorage` only in the browser so server rendering does not fail.

### `components/kids-products.tsx`

Displays baby product cards. Its cart icon calls `addToCart()` with the selected product.

### `components/women-products.tsx`

Displays Womenswear product cards. Its cart icon uses the same `addToCart()` function.

### `components/men-products.tsx`

Displays Menswear product cards. Its cart icon uses the same `addToCart()` function.

### `components/Checkout.tsx`

Displays the cart contents.

- Reads products from `useCart()`.
- Shows the product image, name, brand, price, and quantity.
- Calculates and displays the cart total.
- Shows an empty-cart message when there are no products.

### `app/cart/page.tsx`

The `/cart` route. It renders the navbar, `Checkout`, and footer.

### `app/layout.tsx`

Wraps the application with `CartProvider`, making the cart available across all routes.

## Persistence behavior

The cart is persisted in browser `localStorage` using a dedicated key such as `tredo-cart`.

1. The app starts with an empty cart during server rendering.
2. After the component mounts in the browser, it reads `tredo-cart` from `localStorage`.
3. Saved products are loaded into the cart state.
4. When a product is added or the cart changes, the latest cart is written back to `localStorage`.
5. Refreshing the page or reopening the browser keeps the saved cart contents.

No backend or database is required for this first version. The cart is persisted per browser and device.
