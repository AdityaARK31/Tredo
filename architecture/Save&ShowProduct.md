# Save Product Architecture

## Goal

Allow an admin to complete the product form in `AddProductModal.tsx`, upload one or more product images, and save the product information in MongoDB.

For now, product images will be stored inside MongoDB using GridFS. The product document will store references to the uploaded image IDs instead of storing the image files directly inside the document.

## New files needed

### `lib/gridfs.ts`

Creates and reuses a MongoDB `GridFSBucket` using the existing Mongoose connection. GridFS stores larger files in two MongoDB collections:

```text
fs.files
fs.chunks
```

### `models/Product.ts`

Defines the product schema with:

- Product name
- SKU
- Availability
- Price
- Color
- Quantity
- Product details
- Category
- Subcategory
- Brand
- Product slug
- `imageIds` containing GridFS file references
- Created and updated dates

The SKU should be unique.

### `app/api/products/route.ts`

Handles product API requests.

The `POST` method will:

1. Receive the product form as `FormData`.
2. Validate all product fields.
3. Check whether the SKU already exists.
4. Read the selected image files.
5. Upload the images to GridFS.
6. Collect the returned GridFS file IDs.
7. Generate a product slug.
8. Save the product and image references in MongoDB.
9. Return a success or error response.

A `GET` method can later load saved products for the admin listings page.

### `app/api/products/images/[id]/route.ts`

Reads an image from GridFS by its file ID and streams it back to the browser with the correct content type.

## Existing files to reuse

### `components/AddProductModal.tsx`

Manages the product fields and selected image files. It will submit the form using `FormData`, show a loading state, display success or error notifications, and close after a successful save.

### `components/Dashboard.tsx`

Already opens `AddProductModal.tsx` when the admin clicks “Add a product”. No major structural change is required.

### `lib/mongoose.ts`

Provides the reusable MongoDB connection used by both GridFS and the product API.

### `.env`

Provides the existing server-only MongoDB connection string:

```env
MONGODB_URI=your_mongodb_connection_string
```

No additional environment variable is required for GridFS.

### `package.json`

Mongoose is already installed. The implementation will use the MongoDB driver available through the existing MongoDB/Mongoose setup.

## MongoDB storage structure

```text
products collection
    ↓
Stores product information and imageIds

fs.files collection
    ↓
Stores file metadata

fs.chunks collection
    ↓
Stores the image binary data
```

The product document stores image references, not the raw image binary data.

## Save product flow

```text
Admin opens the Dashboard
          ↓
Admin clicks “Add a product”
          ↓
AddProductModal opens
          ↓
Admin fills in the product fields
          ↓
Admin selects one or more images
          ↓
Admin clicks “Save Product”
          ↓
Form sends FormData to POST /api/products
          ↓
API validates the product fields
          ↓
API checks for a duplicate SKU
          ↓
Images are uploaded to GridFS
          ↓
GridFS returns image IDs
          ↓
Product and image IDs are saved in MongoDB
          ↓
Success response returns to the modal
          ↓
Success toast appears
          ↓
Modal closes
```

## Image display flow

```text
Product contains a GridFS image ID
              ↓
Browser requests /api/products/images/[id]
              ↓
Image API finds the file in GridFS
              ↓
Image data is streamed to the browser
              ↓
Product image is displayed
```

## Important limitations

- GridFS is suitable for this initial implementation but may be slower than dedicated image storage at scale.
- Image file type and size should be validated on the server.
- Only image formats accepted by the form should be stored.
- Failed uploads must not leave an incomplete product record.
- If saving the product fails after uploading images, the uploaded GridFS files should be removed.
- Product image references should be stored as MongoDB ObjectIds.
# Save and Show Product Architecture

## Goal

Save products from `AddProductModal.tsx` into MongoDB, then display the saved product inventory in `Stocks.tsx` for the admin.

## Existing API route to reuse

### `app/api/products/route.ts`

The existing route will support both product operations:

- `POST /api/products` saves a new product and uploads its images to GridFS.
- `GET /api/products` loads saved products for the admin stock view.

The `GET` method will connect to MongoDB, read products through `models/Product.ts`, sort them by newest first, and return safe product information.

The response should include:

- Product name
- SKU
- Category
- Subcategory
- Brand
- Quantity
- Availability
- Price

## Files to reuse

### `components/AddProductModal.tsx`

Collects product information and sends it to `POST /api/products` using `FormData`.

### `components/Stocks.tsx`

Fetches products from `GET /api/products`, stores them in state, and displays the inventory. It will also handle loading, error, empty, and search states.

Stock status can be calculated from the saved quantity:

- Quantity greater than zero: In stock
- Quantity equal to zero: Out of stock

### `models/Product.ts`

Provides the product schema used to save and read product records, including the quantity and availability fields.

### `lib/mongoose.ts`

Provides the reusable MongoDB connection for the product API.

### `lib/gridfs.ts`

Used by the existing `POST` method to upload product images. It is not needed by the stock list unless product images are displayed there.

### `app/admin/stock/page.tsx`

Renders the admin layout with `Sidebar` and `Stocks`. No major structural change is required.

### `.env`

Provides the existing server-only `MONGODB_URI`.

## Files not required for the stock list

### `app/api/products/images/[id]/route.ts`

This route is only needed when product images must be displayed. The stock table can work without loading images.

## Save product flow

```text
Admin opens Dashboard
          ↓
Admin opens AddProductModal
          ↓
Admin fills the product fields and selects images
          ↓
Admin clicks “Save Product”
          ↓
POST /api/products receives FormData
          ↓
Product fields are validated
          ↓
Images are uploaded to GridFS
          ↓
Product and image references are saved in MongoDB
```

## Show product stock flow

```text
Admin opens /admin/stock
          ↓
app/admin/stock/page.tsx renders Stocks
          ↓
Stocks sends GET /api/products
          ↓
Products API connects through lib/mongoose.ts
          ↓
API reads products through models/Product.ts
          ↓
Products are sorted by newest first
          ↓
Product stock data is returned
          ↓
Stocks displays the products
          ↓
Admin can search by product name or SKU
```

## Product data displayed in Stocks

The stock view should display:

- Product name
- SKU
- Category
- Brand
- Quantity
- Availability or calculated stock status
- Price
