
from ..extensions import db


class SaleItem(db.Model):
    __tablename__ = "sale_items"

    __table_args__ = (
    db.CheckConstraint(
        "quantity > 0",
        name="chk_sale_item_quantity"
    ),
    db.CheckConstraint(
        "unit_price >= 0",
        name="chk_sale_item_price"
    ),
    db.CheckConstraint(
        "gst_rate >= 0 AND gst_rate <= 100",
        name="chk_sale_item_gst_rate"
    ),
    db.CheckConstraint(
        "taxable_amount >= 0",
        name="chk_sale_item_taxable"
    ),
    db.CheckConstraint(
        "cgst_amount >= 0",
        name="chk_sale_item_cgst"
    ),
    db.CheckConstraint(
        "sgst_amount >= 0",
        name="chk_sale_item_sgst"
    ),
    db.CheckConstraint(
        "igst_amount >= 0",
        name="chk_sale_item_igst"
    ),
    db.CheckConstraint(
        "total_amount >= 0",
        name="chk_sale_item_total"
    ),
)

    id = db.Column(db.Integer, primary_key=True)

    sale_id = db.Column(
        db.Integer,
        db.ForeignKey("sales.id"),
        nullable=False
    )

    product_id = db.Column(
        db.Integer,
        db.ForeignKey("products.id"),
        nullable=False
    )

    quantity = db.Column(
        db.Integer,
        nullable=False
    )

    # Price and tax rate snapshots at the time of sale
    unit_price = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    gst_rate = db.Column(
        db.Numeric(5, 2),
        nullable=False
    )

    taxable_amount = db.Column(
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

    total_amount = db.Column(
        db.Numeric(12, 2),
        nullable=False
    )

    sale = db.relationship(
        "Sale",
        back_populates="items"
    )

    product = db.relationship(
        "Product",
        backref=db.backref("sale_items", lazy=True)
    )
