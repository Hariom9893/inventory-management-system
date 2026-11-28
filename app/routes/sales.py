
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from uuid import uuid4

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from sqlalchemy.exc import SQLAlchemyError

from ..extensions import db
from ..models import (
    Sale,
    SaleItem,
    Customer,
    Product,
    InventoryTransaction
)
from io import BytesIO
from decimal import Decimal
from xml.sax.saxutils import escape

from flask import send_file
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_RIGHT, TA_CENTER
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle
)

sales_bp = Blueprint("sales", __name__)

SELLER_STATE = "Madhya Pradesh"
MONEY_PLACES = Decimal("0.01")


def money(value):
    return Decimal(str(value)).quantize(
        MONEY_PLACES,
        rounding=ROUND_HALF_UP
    )


def create_invoice_number():
    date_part = datetime.now(timezone.utc).strftime("%Y%m%d")
    unique_part = uuid4().hex[:10].upper()
    return f"INV-{date_part}-{unique_part}"


@sales_bp.route("/sales", methods=["POST"])
@jwt_required()
def create_sale():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Valid JSON body is required"}), 400

    customer_id = data.get("customer_id")
    place_of_supply = data.get("place_of_supply")
    items = data.get("items")

    # Basic validation
    try:
        customer_id = int(customer_id)
        if customer_id <= 0:
            raise ValueError
    except (TypeError, ValueError):
        return jsonify({"error": "Valid customer_id is required"}), 400

    if not isinstance(place_of_supply, str):
        return jsonify({"error": "place_of_supply is required"}), 400

    if place_of_supply.strip().casefold() != SELLER_STATE.casefold():
        return jsonify({
            "error": "Currently, billing is available only within Madhya Pradesh"
        }), 400

    if not isinstance(items, list) or not items:
        return jsonify({"error": "At least one product is required"}), 400

    # Validate logged-in user identity
    try:
        user_id = int(get_jwt_identity())
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid authenticated user identity"}), 401

    # Reject duplicate product IDs in the same invoice
    product_quantities = {}

    for item in items:
        if not isinstance(item, dict):
            return jsonify({"error": "Each item must be an object"}), 400

        try:
            product_id = int(item.get("product_id"))
            quantity = int(item.get("quantity"))

            if product_id <= 0 or quantity <= 0:
                raise ValueError

        except (TypeError, ValueError):
            return jsonify({
                "error": "Each item needs a positive product_id and quantity"
            }), 400

        if product_id in product_quantities:
            return jsonify({
                "error": f"Duplicate product_id: {product_id}"
            }), 400

        product_quantities[product_id] = quantity

    try:
        # Check customer
        customer = db.session.get(Customer, customer_id)

        if not customer:
            return jsonify({"error": "Customer not found"}), 404

        sale_items = []
        inventory_entries = []

        subtotal = Decimal("0.00")
        total_cgst = Decimal("0.00")
        total_sgst = Decimal("0.00")
        total_igst = Decimal("0.00")

        # Lock products in sorted order to reduce deadlock risk
        for product_id in sorted(product_quantities):

            quantity = product_quantities[product_id]

            product = (
                Product.query
                .filter_by(id=product_id)
                .with_for_update()
                .first()
            )

            if not product:
                db.session.rollback()
                return jsonify({
                    "error": f"Product {product_id} not found"
                }), 404

            if product.current_stock < quantity:
                db.session.rollback()
                return jsonify({
                    "error": f"Insufficient stock for {product.name}",
                    "available_stock": product.current_stock,
                    "requested_quantity": quantity
                }), 400

            unit_price = money(product.price)
            gst_rate = Decimal(str(product.gst_rate))

            if gst_rate < 0 or gst_rate > 100:
                db.session.rollback()
                return jsonify({
                    "error": f"Invalid GST rate for {product.name}"
                }), 400

            taxable_amount = money(unit_price * quantity)
            gst_amount = money(
                taxable_amount * gst_rate / Decimal("100")
            )

            # All sales are intra-state (MP)
            cgst = money(gst_amount / Decimal("2"))
            sgst = gst_amount - cgst
            igst = Decimal("0.00")

            line_total = taxable_amount + cgst + sgst

            subtotal += taxable_amount
            total_cgst += cgst
            total_sgst += sgst
            total_igst += igst

            sale_items.append(
                SaleItem(
                    product_id=product.id,
                    quantity=quantity,
                    unit_price=unit_price,
                    gst_rate=gst_rate,
                    taxable_amount=taxable_amount,
                    cgst_amount=cgst,
                    sgst_amount=sgst,
                    igst_amount=igst,
                    total_amount=line_total
                )
            )

            # Deduct stock
            product.current_stock -= quantity

            inventory_entries.append(
                InventoryTransaction(
                    product_id=product.id,
                    user_id=user_id,
                    type="OUT",
                    quantity=quantity
                )
            )

        subtotal = money(subtotal)
        total_cgst = money(total_cgst)
        total_sgst = money(total_sgst)
        total_igst = money(total_igst)

        total_gst = money(
            total_cgst + total_sgst + total_igst
        )

        grand_total = money(subtotal + total_gst)

        # Create sale
        sale = Sale(
            invoice_number=create_invoice_number(),
            customer_id=customer.id,
            place_of_supply=SELLER_STATE,
            tax_type="INTRA_STATE",
            subtotal=subtotal,
            cgst_amount=total_cgst,
            sgst_amount=total_sgst,
            igst_amount=total_igst,
            total_gst=total_gst,
            grand_total=grand_total,
            items=sale_items
        )

        db.session.add(sale)
        db.session.add_all(inventory_entries)

        # Single atomic commit
        db.session.commit()

        return jsonify({
            "message": "Invoice created successfully",
            "sale": {
                "id": sale.id,
                "invoice_number": sale.invoice_number,
                "customer_id": sale.customer_id,
                "place_of_supply": sale.place_of_supply,
                "tax_type": sale.tax_type,
                "subtotal": str(subtotal),
                "cgst_amount": str(total_cgst),
                "sgst_amount": str(total_sgst),
                "igst_amount": str(total_igst),
                "total_gst": str(total_gst),
                "grand_total": str(grand_total),
                "created_at": sale.created_at.isoformat(),
                "items": [
                    {
                        "product_id": item.product_id,
                        "quantity": item.quantity,
                        "unit_price": str(item.unit_price),
                        "gst_rate": str(item.gst_rate),
                        "taxable_amount": str(item.taxable_amount),
                        "cgst_amount": str(item.cgst_amount),
                        "sgst_amount": str(item.sgst_amount),
                        "igst_amount": str(item.igst_amount),
                        "total_amount": str(item.total_amount)
                    }
                    for item in sale.items
                ]
            }
        }), 201

    except (InvalidOperation, ValueError):
        db.session.rollback()
        return jsonify({"error": "Invalid monetary or numeric value"}), 400

    except SQLAlchemyError:
        db.session.rollback()
        return jsonify({
            "error": "Database error while creating invoice"
        }), 500

    except Exception:
        db.session.rollback()
        return jsonify({
            "error": "Unexpected error while creating invoice"
        }), 500


def serialize_sale(sale, include_items=False):
    """Convert a Sale object into JSON-friendly data."""

    customer = sale.customer

    result = {
        "id": sale.id,
        "invoice_number": sale.invoice_number,
        "customer_id": sale.customer_id,
        "customer": {
            "id": customer.id,
            "name": customer.name,
            "phone": customer.phone,
            "email": customer.email,
            "billing_address": customer.billing_address
        } if customer else None,
        "place_of_supply": sale.place_of_supply,
        "tax_type": sale.tax_type,
        "subtotal": str(sale.subtotal),
        "cgst_amount": str(sale.cgst_amount),
        "sgst_amount": str(sale.sgst_amount),
        "igst_amount": str(sale.igst_amount),
        "total_gst": str(sale.total_gst),
        "grand_total": str(sale.grand_total),
        "created_at": sale.created_at.isoformat() if sale.created_at else None
    }

    if include_items:
        result["items"] = [
            {
                "id": item.id,
                "product_id": item.product_id,
                "product_name": item.product.name if item.product else None,
                "sku": item.product.sku if item.product else None,
                "quantity": item.quantity,
                "unit_price": str(item.unit_price),
                "gst_rate": str(item.gst_rate),
                "taxable_amount": str(item.taxable_amount),
                "cgst_amount": str(item.cgst_amount),
                "sgst_amount": str(item.sgst_amount),
                "igst_amount": str(item.igst_amount),
                "total_amount": str(item.total_amount)
            }
            for item in sale.items
        ]

    return result


# GET ALL SALES - Search + Filter + Pagination
@sales_bp.route("/sales", methods=["GET"])
@jwt_required()
def get_sales():

    query = Sale.query

    # Search by invoice number or customer name
    search = request.args.get("search", "").strip()

    if search:
        query = query.filter(
            db.or_(
                Sale.invoice_number.ilike(f"%{search}%"),
                Sale.customer.has(Customer.name.ilike(f"%{search}%"))
            )
        )

    # Filter by customer
    customer_id_raw = request.args.get("customer_id")
    if customer_id_raw is not None:
        try:
            customer_id = int(customer_id_raw)
            if customer_id <= 0:
                return {"error": "Customer ID must be positive"}, 400
        except ValueError:
            return {"error": "Customer ID must be an integer"}, 400

        query = query.filter(Sale.customer_id == customer_id)

    # Pagination
    page = request.args.get("page", default=1, type=int)
    per_page = request.args.get("per_page", default=10, type=int)

    if page < 1:
        return {"error": "Page must be at least 1"}, 400

    if per_page < 1 or per_page > 100:
        return {"error": "per_page must be between 1 and 100"}, 400

    total = query.count()

    sales = (
        query
        .order_by(Sale.created_at.desc(), Sale.id.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
        .all()
    )

    result = []

    for sale in sales:
        sale_data = serialize_sale(sale)
        sale_data["items_count"] = len(sale.items)
        result.append(sale_data)

    return jsonify({
        "sales": result,
        "pagination": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": (total + per_page - 1) // per_page
        }
    }), 200


# GET SINGLE SALE / INVOICE DETAILS
@sales_bp.route("/sales/<int:sale_id>", methods=["GET"])
@jwt_required()
def get_sale_by_id(sale_id):

    sale = db.session.get(Sale, sale_id)

    if not sale:
        return {"error": "Invoice not found"}, 404

    return jsonify({
        "sale": serialize_sale(sale, include_items=True)
    }), 200


@sales_bp.route("/sales/<int:sale_id>/invoice.pdf", methods=["GET"])
@jwt_required()
def download_invoice_pdf(sale_id):

    sale = db.session.get(Sale, sale_id)

    if not sale:
        return {"error": "Invoice not found"}, 404

    customer = sale.customer

    buffer = BytesIO()

    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=15 * mm,
        bottomMargin=15 * mm
    )

    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        "InvoiceTitle",
        parent=styles["Title"],
        fontSize=22,
        alignment=TA_CENTER,
        textColor=colors.HexColor("#1E3A8A"),
        spaceAfter=15
    )

    normal_style = styles["Normal"]

    elements = []

    # Business details - replace with actual registered details
    elements.append(Paragraph("YOUR SHOP NAME", title_style))
    elements.append(Paragraph(
        "Your Shop Address, Indore, Madhya Pradesh",
        ParagraphStyle(
            "ShopAddress",
            parent=normal_style,
            alignment=TA_CENTER
        )
    ))
    elements.append(Paragraph(
        "GSTIN: NOT PROVIDED",
        ParagraphStyle(
            "GSTIN",
            parent=normal_style,
            alignment=TA_CENTER
        )
    ))

    elements.append(Spacer(1, 15))

    elements.append(Paragraph(
        "<b>TAX INVOICE</b>",
        ParagraphStyle(
            "TaxInvoice",
            parent=normal_style,
            fontSize=16,
            alignment=TA_CENTER,
            spaceAfter=12
        )
    ))

    # Invoice and customer information
    invoice_data = [
        [
            Paragraph(
                f"<b>Invoice No:</b> {escape(sale.invoice_number)}",
                normal_style
            ),
            Paragraph(
                f"<b>Date:</b> {sale.created_at.strftime('%d-%m-%Y')}",
                normal_style
            )
        ],
        [
            Paragraph(
                f"<b>Customer:</b> {escape(customer.name if customer else 'N/A')}",
                normal_style
            ),
            Paragraph(
                f"<b>Phone:</b> {escape(customer.phone or 'N/A') if customer else 'N/A'}",
                normal_style
            )
        ],
        [
            Paragraph(
                f"<b>Address:</b> {escape(customer.billing_address or 'N/A') if customer else 'N/A'}",
                normal_style
            ),
            Paragraph(
                f"<b>Place of Supply:</b> {escape(sale.place_of_supply)}",
                normal_style
            )
        ]
    ]

    info_table = Table(invoice_data, colWidths=[85 * mm, 85 * mm])

    info_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F1F5F9")),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.grey),
        ("INNERGRID", (0, 0), (-1, -1), 0.3, colors.lightgrey),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8)
    ]))

    elements.append(info_table)
    elements.append(Spacer(1, 15))

    # Product table
    table_data = [[
        "Product",
        "SKU",
        "Qty",
        "Price",
        "GST %",
        "Taxable",
        "Total"
    ]]

    for item in sale.items:
        product_name = item.product.name if item.product else "Product unavailable"
        sku = item.product.sku if item.product else "N/A"

        table_data.append([
            Paragraph(escape(product_name), normal_style),
            escape(sku),
            str(item.quantity),
            f"{Decimal(str(item.unit_price)):.2f}",
            f"{Decimal(str(item.gst_rate)):.2f}%",
            f"{Decimal(str(item.taxable_amount)):.2f}",
            f"{Decimal(str(item.total_amount)):.2f}"
        ])

    product_table = Table(
        table_data,
        colWidths=[
            35 * mm, 22 * mm, 12 * mm,
            23 * mm, 16 * mm, 25 * mm, 27 * mm
        ],
        repeatRows=1
    )

    product_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E3A8A")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7)
    ]))

    elements.append(product_table)
    elements.append(Spacer(1, 15))

    # GST summary
    summary_data = [
        ["Subtotal", f"Rs. {Decimal(str(sale.subtotal)):.2f}"],
        ["CGST", f"Rs. {Decimal(str(sale.cgst_amount)):.2f}"],
        ["SGST", f"Rs. {Decimal(str(sale.sgst_amount)):.2f}"],
        ["IGST", f"Rs. {Decimal(str(sale.igst_amount)):.2f}"],
        ["Total GST", f"Rs. {Decimal(str(sale.total_gst)):.2f}"],
        ["GRAND TOTAL", f"Rs. {Decimal(str(sale.grand_total)):.2f}"]
    ]

    summary_table = Table(
        summary_data,
        colWidths=[45 * mm, 45 * mm],
        hAlign="RIGHT"
    )

    summary_table.setStyle(TableStyle([
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("FONTNAME", (0, 0), (-1, -2), "Helvetica"),
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#DBEAFE")),
        ("LINEABOVE", (0, -1), (-1, -1), 1, colors.HexColor("#1E3A8A")),
        ("FONTSIZE", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6)
    ]))

    elements.append(summary_table)
    elements.append(Spacer(1, 35))

    elements.append(Paragraph(
        "Thank you for your business!",
        ParagraphStyle(
            "Footer",
            parent=normal_style,
            alignment=TA_CENTER,
            textColor=colors.HexColor("#475569")
        )
    ))

    elements.append(Spacer(1, 25))

    elements.append(Paragraph(
        "Authorized Signature",
        ParagraphStyle(
            "Signature",
            parent=normal_style,
            alignment=TA_RIGHT
        )
    ))

    document.build(elements)

    buffer.seek(0)

    return send_file(
        buffer,
        mimetype="application/pdf",
        as_attachment=True,
        download_name=f"{sale.invoice_number}.pdf"
    )
