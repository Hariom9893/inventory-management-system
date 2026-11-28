
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity

from ..extensions import db
from ..models import Product, Category, InventoryTransaction
from .auth import admin_required

product_bp = Blueprint("product", __name__)


def validate_gst_rate(gst_rate):
    """Validate GST rate as a number between 0 and 100."""
    if (
        isinstance(gst_rate, bool)
        or not isinstance(gst_rate, (int, float))
        or not 0 <= gst_rate <= 100
    ):
        return False

    return True


def serialize_product(product):
    """Return consistent product data for API responses."""
    return {
        "id": product.id,
        "name": product.name,
        "sku": product.sku,
        "description": product.description,
        "price": float(product.price),
        "gst_rate": float(product.gst_rate),
        "current_stock": product.current_stock,
        "low_stock_threshold": product.low_stock_threshold,
        "category_id": product.category_id,
    }


@product_bp.route("/products", methods=["POST"])
@admin_required()
def create_product():
    data = request.get_json(silent=True)

    if not data:
        return {"error": "Request body is required"}, 400

    name = data.get("name")
    sku = data.get("sku")
    description = data.get("description")
    price = data.get("price")
    gst_rate = data.get("gst_rate", 18.00)
    low_stock_threshold = data.get("low_stock_threshold")
    category_id = data.get("category_id")

    # Required fields
    if not name or not sku or price is None:
        return {
            "error": "Name, SKU and price are required"
        }, 400

    # Price validation
    if (
        isinstance(price, bool)
        or not isinstance(price, (int, float))
    ):
        return {"error": "Price must be a number"}, 400

    if price < 0:
        return {"error": "Price cannot be negative"}, 400

    # GST validation
    if not validate_gst_rate(gst_rate):
        return {
            "error": "GST rate must be a number between 0 and 100"
        }, 400

    # SKU uniqueness
    existing_product = Product.query.filter_by(sku=sku).first()

    if existing_product:
        return {
            "error": "Product with this SKU already exists"
        }, 409

    # Low stock threshold validation
    if low_stock_threshold is None:
        low_stock_threshold = 10

    if (
        not isinstance(low_stock_threshold, int)
        or isinstance(low_stock_threshold, bool)
    ):
        return {
            "error": "Low stock threshold must be an integer"
        }, 400

    if low_stock_threshold < 0:
        return {
            "error": "Low stock threshold cannot be negative"
        }, 400

    # Category validation
    if category_id is not None:
        if (
            not isinstance(category_id, int)
            or isinstance(category_id, bool)
        ):
            return {
                "error": "Category ID must be an integer"
            }, 400

        category = db.session.get(Category, category_id)

        if not category:
            return {"error": "Category not found"}, 404

    # Create product
    product = Product(
        name=name,
        sku=sku,
        description=description,
        price=price,
        gst_rate=gst_rate,
        current_stock=0,
        low_stock_threshold=low_stock_threshold,
        category_id=category_id,
    )

    try:
        db.session.add(product)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return {
            "error": "Product creation failed. Check the submitted data."
        }, 500

    return {
        "message": "Product created successfully",
        "product": serialize_product(product),
    }, 201


@product_bp.route("/products", methods=["GET"])
def display_product():
    query = Product.query

    # Search by product name or SKU
    search = request.args.get("search", "").strip()

    if search:
        query = query.filter(
            db.or_(
                Product.name.ilike(f"%{search}%"),
                Product.sku.ilike(f"%{search}%"),
            )
        )

    # Filter by category ID
    category_id = request.args.get("category_id", type=int)

    if category_id is not None:
        if category_id <= 0:
            return {"error": "Category ID must be positive"}, 400

        query = query.filter(Product.category_id == category_id)

    # Filter low-stock products
    low_stock = request.args.get("low_stock")

    if low_stock is not None:
        if low_stock.lower() not in ("true", "false"):
            return {"error": "low_stock must be true or false"}, 400

        if low_stock.lower() == "true":
            query = query.filter(
                Product.current_stock <= Product.low_stock_threshold
            )
        else:
            query = query.filter(
                Product.current_stock > Product.low_stock_threshold
            )

    # Pagination validation
    page = request.args.get("page", default=1, type=int)
    per_page = request.args.get("per_page", default=10, type=int)

    if page < 1:
        return {"error": "Page must be at least 1"}, 400

    if per_page < 1 or per_page > 100:
        return {"error": "per_page must be between 1 and 100"}, 400

    # Total count before pagination
    total = query.count()

    # Fetch requested page
    products = (
        query.order_by(Product.id.asc())
        .offset((page - 1) * per_page)
        .limit(per_page)
        .all()
    )

    result = [serialize_product(product) for product in products]

    return jsonify({
        "products": result,
        "pagination": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": (total + per_page - 1) // per_page,
        },
    }), 200


@product_bp.route("/products/<int:id>", methods=["GET"])
def get_product_by_id(id):
    product = db.session.get(Product, id)

    if not product:
        return {"error": "Product not found"}, 404

    return jsonify(serialize_product(product)), 200


@product_bp.route("/products/<int:id>", methods=["PUT"])
@admin_required()
def update_product(id):
    data = request.get_json(silent=True)

    if not data:
        return {"error": "Request body is required"}, 400

    # Find product
    product = db.session.get(Product, id)

    if not product:
        return {"error": "Product not found"}, 404

    # Required fields for PUT
    name = data.get("name")
    sku = data.get("sku")
    price = data.get("price")

    if not name or not sku or price is None:
        return {
            "error": "Name, SKU and price are required"
        }, 400

    description = data.get("description")
    low_stock_threshold = data.get("low_stock_threshold", 10)
    category_id = data.get("category_id")

    # If GST is omitted, preserve the current rate
    gst_rate = data.get("gst_rate", float(product.gst_rate))

    # Price validation
    if (
        isinstance(price, bool)
        or not isinstance(price, (int, float))
    ):
        return {"error": "Price must be a number"}, 400

    if price < 0:
        return {"error": "Price cannot be negative"}, 400

    # GST validation
    if not validate_gst_rate(gst_rate):
        return {
            "error": "GST rate must be a number between 0 and 100"
        }, 400

    # SKU uniqueness (exclude current product)
    existing_product = Product.query.filter(
        Product.sku == sku,
        Product.id != id,
    ).first()

    if existing_product:
        return {"error": "SKU already exists"}, 409

    # Low stock threshold validation
    if (
        not isinstance(low_stock_threshold, int)
        or isinstance(low_stock_threshold, bool)
    ):
        return {
            "error": "Low stock threshold must be an integer"
        }, 400

    if low_stock_threshold < 0:
        return {
            "error": "Low stock threshold cannot be negative"
        }, 400

    # Category validation
    if category_id is not None:
        if (
            not isinstance(category_id, int)
            or isinstance(category_id, bool)
        ):
            return {
                "error": "Category ID must be an integer"
            }, 400

        category = db.session.get(Category, category_id)

        if not category:
            return {"error": "Category not found"}, 404

    # Update product fields
    product.name = name
    product.sku = sku
    product.description = description
    product.price = price
    product.gst_rate = gst_rate
    product.low_stock_threshold = low_stock_threshold
    product.category_id = category_id

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return {
            "error": "Product update failed. Check the submitted data."
        }, 500

    return {
        "message": "Product updated successfully",
        "product": serialize_product(product),
    }, 200


@product_bp.route("/products/<int:id>", methods=["DELETE"])
@admin_required()
def delete_product(id):
    product = db.session.get(Product, id)

    if not product:
        return {"error": "Product not found"}, 404

    existing_transactions = InventoryTransaction.query.filter_by(
        product_id=id
    ).first()

    if existing_transactions:
        return {
            "error": (
                "Cannot delete product because inventory "
                "transaction history exists"
            )
        }, 409

    try:
        db.session.delete(product)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return {"error": "Product deletion failed"}, 500

    return {"message": "Product deleted successfully"}, 200


@product_bp.route("/products/<int:id>/stock-in", methods=["POST"])
@admin_required()
def stock_in(id):
    data = request.get_json(silent=True)

    if not data:
        return {"error": "Request body is required"}, 400

    quantity = data.get("quantity")

    if (
        not isinstance(quantity, int)
        or isinstance(quantity, bool)
        or quantity <= 0
    ):
        return {"error": "Quantity must be a positive integer"}, 400

    user_id = int(get_jwt_identity())

    try:
        # Atomic stock increment
        result = (
            db.session.query(Product)
            .filter(Product.id == id)
            .update(
                {
                    Product.current_stock:
                        Product.current_stock + quantity
                },
                synchronize_session=False,
            )
        )

        if result == 0:
            db.session.rollback()
            return {"error": "Product not found"}, 404

        transaction = InventoryTransaction(
            product_id=id,
            user_id=user_id,
            type="IN",
            quantity=quantity,
        )

        db.session.add(transaction)
        db.session.flush()

        product = db.session.get(Product, id)
        current_stock = product.current_stock

        db.session.commit()

    except Exception:
        db.session.rollback()
        return {"error": "Stock-in operation failed"}, 500

    return {
        "message": "Stock added successfully",
        "product_id": id,
        "quantity_added": quantity,
        "current_stock": current_stock,
    }, 200


@product_bp.route("/products/<int:id>/stock-out", methods=["POST"])
@admin_required()
def stock_out(id):
    data = request.get_json(silent=True)

    if not data:
        return {"error": "Request body is required"}, 400

    quantity = data.get("quantity")

    if (
        not isinstance(quantity, int)
        or isinstance(quantity, bool)
        or quantity <= 0
    ):
        return {"error": "Quantity must be a positive integer"}, 400

    user_id = int(get_jwt_identity())

    try:
        # Atomic decrement only if sufficient stock exists
        result = (
            db.session.query(Product)
            .filter(
                Product.id == id,
                Product.current_stock >= quantity,
            )
            .update(
                {
                    Product.current_stock:
                        Product.current_stock - quantity
                },
                synchronize_session=False,
            )
        )

        if result == 0:
            db.session.rollback()

            product_exists = db.session.get(Product, id)

            if not product_exists:
                return {"error": "Product not found"}, 404

            return {"error": "Insufficient stock"}, 400

        transaction = InventoryTransaction(
            product_id=id,
            user_id=user_id,
            type="OUT",
            quantity=quantity,
        )

        db.session.add(transaction)
        db.session.flush()

        product = db.session.get(Product, id)
        current_stock = product.current_stock

        db.session.commit()

    except Exception:
        db.session.rollback()
        return {"error": "Stock-out operation failed"}, 500

    return {
        "message": "Stock issued successfully",
        "product_id": id,
        "quantity_removed": quantity,
        "current_stock": current_stock,
    }, 200


@product_bp.route("/products/low-stock", methods=["GET"])
@jwt_required()
def get_low_stock_products():
    products = Product.query.filter(
        Product.current_stock <= Product.low_stock_threshold
    ).all()

    result = []

    for product in products:
        result.append({
            "id": product.id,
            "name": product.name,
            "sku": product.sku,
            "current_stock": product.current_stock,
            "low_stock_threshold": product.low_stock_threshold,
            "gst_rate": float(product.gst_rate),
        })

    return jsonify(result), 200
