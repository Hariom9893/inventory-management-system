from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required

from ..models import InventoryTransaction, Product, User
from ..extensions import db

inventory_bp = Blueprint("inventory", __name__)



@inventory_bp.route("/inventory/transactions", methods=["GET"])
@jwt_required()
def get_inventory_transactions():

    query = (
        db.session.query(
            InventoryTransaction,
            Product.name.label("product_name"),
            User.name.label("user_name")
        )
        .outerjoin(
            Product,
            InventoryTransaction.product_id == Product.id
        )
        .outerjoin(
            User,
            InventoryTransaction.user_id == User.id
        )
    )

    # Product ID filter
    product_id_raw = request.args.get("product_id")

    if product_id_raw is not None:
        try:
            product_id = int(product_id_raw)
        except ValueError:
            return {"error": "Product ID must be an integer"}, 400

        if product_id <= 0:
            return {"error": "Product ID must be positive"}, 400

        query = query.filter(
            InventoryTransaction.product_id == product_id
        )

    # Transaction type filter
    transaction_type = request.args.get("type")

    if transaction_type is not None:
        transaction_type = transaction_type.upper()

        if transaction_type not in ("IN", "OUT"):
            return {"error": "Type must be IN or OUT"}, 400

        query = query.filter(
            InventoryTransaction.type == transaction_type
        )

    # Fetch newest transactions first
    transactions = query.order_by(
        InventoryTransaction.created_at.desc(),
        InventoryTransaction.id.desc()
    ).all()

    # Serialize response
    result = []

    for transaction, product_name, user_name in transactions:
        result.append({
            "id": transaction.id,
            "product_id": transaction.product_id,
            "product_name": product_name,
            "user_id": transaction.user_id,
            "user_name": user_name,
            "type": transaction.type,
            "quantity": transaction.quantity,
            "created_at": (
                transaction.created_at.isoformat()
                if transaction.created_at
                else None
            )
        })

    return jsonify(result), 200
