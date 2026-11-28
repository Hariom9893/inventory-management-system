
from flask import Blueprint, request, jsonify
from sqlalchemy import or_

from ..extensions import db
from ..models import Customer
from .auth import admin_required

customer_bp = Blueprint("customer", __name__)


def serialize_customer(customer):
    return {
        "id": customer.id,
        "name": customer.name,
        "phone": customer.phone,
        "email": customer.email,
        "billing_address": customer.billing_address,
        "created_at": (
            customer.created_at.isoformat()
            if customer.created_at
            else None
        ),
    }


def validate_optional_string(value, field, max_length):
    if value is not None and not isinstance(value, str):
        return f"{field} must be a string"

    if value is not None and len(value) > max_length:
        return f"{field} must not exceed {max_length} characters"

    return None


def validate_email(email):
    if email is None or email == "":
        return None

    if (
        not isinstance(email, str)
        or email.count("@") != 1
        or email.startswith("@")
        or email.endswith("@")
        or " " in email
    ):
        return "Invalid email address"

    return None


def check_duplicate_contact(phone, email, exclude_id=None):
    query = Customer.query

    if exclude_id is not None:
        query = query.filter(Customer.id != exclude_id)

    conditions = []

    if phone:
        conditions.append(Customer.phone == phone)

    if email:
        conditions.append(Customer.email == email)

    if conditions and query.filter(or_(*conditions)).first():
        return True

    return False


@customer_bp.route("/customers", methods=["POST"])
@admin_required()
def create_customer():
    data = request.get_json(silent=True)

    if not isinstance(data, dict) or not data:
        return {"error": "A valid JSON request body is required"}, 400

    name = data.get("name")
    phone = data.get("phone")
    email = data.get("email")
    billing_address = data.get("billing_address")

    if not isinstance(name, str) or not name.strip():
        return {"error": "Customer name is required"}, 400

    name = name.strip()

    if len(name) > 100:
        return {"error": "Name must not exceed 100 characters"}, 400

    for value, field, max_length in [
        (phone, "Phone", 20),
        (email, "Email", 120),
        (billing_address, "Billing address", 500),
    ]:
        error = validate_optional_string(value, field, max_length)
        if error:
            return {"error": error}, 400

    phone = phone.strip() if phone else None
    email = email.strip().lower() if email else None
    billing_address = (
        billing_address.strip() if billing_address else None
    )

    email_error = validate_email(email)
    if email_error:
        return {"error": email_error}, 400

    if check_duplicate_contact(phone, email):
        return {
            "error": "A customer with this phone or email already exists"
        }, 409

    customer = Customer(
        name=name,
        phone=phone,
        email=email,
        billing_address=billing_address,
    )

    try:
        db.session.add(customer)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return {"error": "Customer creation failed"}, 500

    return {
        "message": "Customer created successfully",
        "customer": serialize_customer(customer),
    }, 201


@customer_bp.route("/customers", methods=["GET"])
@admin_required()
def list_customers():
    search = request.args.get("search", "").strip()
    page = request.args.get("page", default=1, type=int)
    per_page = request.args.get("per_page", default=10, type=int)

    if page < 1:
        return {"error": "Page must be at least 1"}, 400

    if per_page < 1 or per_page > 100:
        return {"error": "per_page must be between 1 and 100"}, 400

    query = Customer.query

    if search:
        pattern = f"%{search}%"
        query = query.filter(
            or_(
                Customer.name.ilike(pattern),
                Customer.phone.ilike(pattern),
                Customer.email.ilike(pattern),
            )
        )

    total = query.count()

    customers = (
        query.order_by(Customer.id.asc())
        .offset((page - 1) * per_page)
        .limit(per_page)
        .all()
    )

    return jsonify({
        "customers": [
            serialize_customer(customer) for customer in customers
        ],
        "pagination": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": (total + per_page - 1) // per_page,
        },
    }), 200


@customer_bp.route("/customers/<int:id>", methods=["GET"])
@admin_required()
def get_customer(id):
    customer = db.session.get(Customer, id)

    if not customer:
        return {"error": "Customer not found"}, 404

    return jsonify(serialize_customer(customer)), 200


@customer_bp.route("/customers/<int:id>", methods=["PUT"])
@admin_required()
def update_customer(id):
    data = request.get_json(silent=True)

    if not isinstance(data, dict) or not data:
        return {"error": "A valid JSON request body is required"}, 400

    customer = db.session.get(Customer, id)

    if not customer:
        return {"error": "Customer not found"}, 404

    # Update only fields explicitly supplied.
    name = data.get("name", customer.name)
    phone = data.get("phone", customer.phone)
    email = data.get("email", customer.email)
    billing_address = data.get(
        "billing_address", customer.billing_address
    )

    if not isinstance(name, str) or not name.strip():
        return {"error": "Customer name is required"}, 400

    name = name.strip()

    if len(name) > 100:
        return {"error": "Name must not exceed 100 characters"}, 400

    for value, field, max_length in [
        (phone, "Phone", 20),
        (email, "Email", 120),
        (billing_address, "Billing address", 500),
    ]:
        error = validate_optional_string(value, field, max_length)
        if error:
            return {"error": error}, 400

    phone = phone.strip() if phone else None
    email = email.strip().lower() if email else None
    billing_address = (
        billing_address.strip() if billing_address else None
    )

    email_error = validate_email(email)
    if email_error:
        return {"error": email_error}, 400

    if check_duplicate_contact(phone, email, exclude_id=id):
        return {
            "error": "Another customer already uses this phone or email"
        }, 409

    customer.name = name
    customer.phone = phone
    customer.email = email
    customer.billing_address = billing_address

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        return {"error": "Customer update failed"}, 500

    return {
        "message": "Customer updated successfully",
        "customer": serialize_customer(customer),
    }, 200


@customer_bp.route("/customers/<int:id>", methods=["DELETE"])
@admin_required()
def delete_customer(id):
    customer = db.session.get(Customer, id)

    if not customer:
        return {"error": "Customer not found"}, 404

    try:
        db.session.delete(customer)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return {
            "error": "Customer deletion failed"
        }, 500

    return {"message": "Customer deleted successfully"}, 200
