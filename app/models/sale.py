
from datetime import datetime, timezone

from ..extensions import db


class Sale(db.Model):
    __tablename__ = "sales"

    __table_args__ = (
    db.CheckConstraint(
        "tax_type IN ('INTRA_STATE', 'INTER_STATE')",
        name="chk_sale_tax_type"
    ),
    db.CheckConstraint(
        "subtotal >= 0",
        name="chk_sale_subtotal"
    ),
    db.CheckConstraint(
        "total_gst >= 0",
        name="chk_sale_total_gst"
    ),
    db.CheckConstraint(
        "grand_total >= 0",
        name="chk_sale_grand_total"
    ),
    db.CheckConstraint(
        "cgst_amount >= 0",
        name="chk_sale_cgst"
    ),
    db.CheckConstraint(
        "sgst_amount >= 0",
        name="chk_sale_sgst"
    ),
    db.CheckConstraint(
        "igst_amount >= 0",
        name="chk_sale_igst"
    ),
)

    id = db.Column(db.Integer, primary_key=True)

    invoice_number = db.Column(
        db.String(50),
        nullable=False,
        unique=True
    )

    customer_id = db.Column(
        db.Integer,
        db.ForeignKey("customers.id"),
        nullable=False
    )

    place_of_supply = db.Column(
        db.String(100),
        nullable=False
    )

    tax_type = db.Column(
        db.String(12),
        nullable=False
    )

    subtotal = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    cgst_amount = db.Column(
        db.Numeric(12, 2),
        nullable=False,
        default=0
    )

    sgst_amount = db.Column(
        db.Numeric(12, 2),
        nullable=False,
        default=0
    )

    igst_amount = db.Column(
        db.Numeric(12, 2),
        nullable=False,
        default=0
    )

    total_gst = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    grand_total = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    created_at = db.Column(
        db.DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc)
    )

    customer = db.relationship(
        "Customer",
        backref=db.backref("sales", lazy=True)
    )

    items = db.relationship(
        "SaleItem",
        back_populates="sale",
        cascade="all, delete-orphan"
    )
