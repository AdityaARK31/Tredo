# SQLite Structure

## Purpose

Replace MongoDB with SQLite for local customer demonstrations. The application will run on localhost, and existing MongoDB data does not need to be retained or migrated.

This structure is now implemented. SQLite starts with a fresh database and no MongoDB data is imported.

## Where data will be stored

SQLite stores the application's structured data in a file on the computer running the app:

```text
data/tredo.sqlite
```

This file will contain users, products, orders, order items, and reviews. Saved data persists when the application is closed or restarted. A separate database server is not required.

The browser communicates with the Next.js application. Only server-side application code opens the database file; the browser does not access it directly.

Product images will be stored separately in `uploads/products/`. Their filenames or relative paths will be saved in the database. This replaces the current MongoDB GridFS image storage.

## Files and folders

```text
my-app/
├── data/
│   └── tredo.sqlite          # Saved users, products, orders, and reviews
├── uploads/
│   └── products/            # Uploaded product image files
├── lib/
│   ├── db.ts                # Opens SQLite and provides database access
│   └── schema.sql           # Defines tables and relationships
├── app/
│   └── api/                 # Existing routes updated to use SQLite
└── .gitignore               # Excludes local database files and uploads
```

### `data/tredo.sqlite`

Generated when the database is initialized. Contains tables and records rather than plain text, so it should be inspected with a SQLite viewer or SQL queries instead of edited in a text editor.

SQLite may create supporting journal files beside the database while the application runs. Depending on the configured journal mode, these can include `tredo.sqlite-journal`, `tredo.sqlite-wal`, or `tredo.sqlite-shm`.

### `lib/db.ts`

Provides a shared server-side entry point for opening the database and executing queries. Initialization must ensure that the data directory and required tables exist.

A SQLite driver will also need to be selected and configured for the project's Node.js runtime.

### `lib/schema.sql`

Defines the tables, columns, constraints, indexes, and relationships. The main tables include:

| Table | Purpose |
| --- | --- |
| `users` | User details and password hashes |
| `products` | Product details, pricing, and listing status |
| `product_images` | Image filenames linked to products |
| `orders` | Customer, delivery, and order details |
| `order_items` | Products, quantities, and purchase-time values for each order |
| `reviews` | Reviews associated with users and products |

The schema preserves the fields and relationships used by the existing application.

### `uploads/products/`

Stores uploaded product images as files on disk. An API route will serve these images to the browser because this directory is outside Next.js's `public` directory.

### `app/api/`

Existing authentication, product, order, review, and admin routes will be updated to read and write SQLite records. Image routes will use local file storage instead of GridFS.

Preserving existing API response formats will allow the UI to remain largely unchanged. Any server-rendered pages that query MongoDB directly will also need to use SQLite.

### `.gitignore`

Exclude the local database, its supporting journal files, and uploaded images from Git. Keep the schema and database access code in version control.

## Data flow

```mermaid
flowchart TD
    A[Browser: localhost:3000] -->|Submit a product, signup, or order| B[Next.js API route]
    B -->|Validate input| C[lib/db.ts]
    C -->|Read or write records| D[(data/tredo.sqlite)]
    D --> C
    C --> B
    B -->|Return result| A
    B -->|Save or serve product images| E[uploads/products/]
```

### Example: adding a product

1. The browser sends product details and images to the API.
2. The API validates the submitted data.
3. The API saves the images in `uploads/products/`.
4. The API saves product details and image filenames in SQLite.
5. The product listing reads those records and displays the product and its images.

Implementation should clean up uploaded files if saving the product fails, so failed requests do not leave unused images behind.

## How to see the data

| Method | What it shows |
| --- | --- |
| Existing admin dashboard | Products, users, and orders through the application |
| SQLite database viewer | Tables and rows by opening `data/tredo.sqlite` |
| SQL queries | Specific records or filtered results |

For example, this query lists saved products:

```sql
SELECT * FROM products;
```

If the SQLite command-line tool is installed, the database can be opened from the project directory with:

```sh
sqlite3 data/tredo.sqlite
```

Useful commands inside the SQLite shell:

```text
.tables
.schema products
SELECT * FROM products;
.quit
```

## Moving or backing up the local demo

Both the database and uploaded images are needed to preserve the complete demo:

```text
data/
uploads/products/
```

For a simple file-based copy, stop the application and close database viewers before copying these folders. Keep any remaining SQLite supporting files together with the database; do not delete them manually. Copying only `tredo.sqlite` while it is actively being written can miss data stored in a write-ahead log.

The destination computer also needs the application code, its dependencies, and the required runtime configuration to run the demo.

## Migration scope

The implementation replaces Mongoose models and queries, MongoDB-specific ID validation, and GridFS storage. Authentication, product management, image display, orders, and reviews now use SQLite and local image files.

No existing MongoDB records or images will be imported. SQLite will start with a fresh database.
