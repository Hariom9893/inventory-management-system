"""${message}

Revision ID: ${up_revision}
Revises: ${down_revision | comma,n}
Create Date: ${create_date}

"""
from alembic import op
import sqlalchemy as sa
${imports if imports else ""}

# revision identifiers, used by Alembic.
revision = ${repr(up_revision)}
down_revision = ${repr(down_revision)}
branch_labels = ${repr(branch_labels)}
depends_on = ${repr(depends_on)}


def upgrade():
    # Increase tax_type length
    op.alter_column(
        "sales",
        "tax_type",
        existing_type=sa.String(length=10),
        type_=sa.String(length=12),
        existing_nullable=False
    )

    # Sales constraints
    op.create_check_constraint(
        "chk_sale_tax_type",
        "sales",
        "tax_type IN ('INTRA_STATE', 'INTER_STATE')"
    )

    op.create_check_constraint(
        "chk_sale_cgst", "sales", "cgst_amount >= 0"
    )
    op.create_check_constraint(
        "chk_sale_sgst", "sales", "sgst_amount >= 0"
    )
    op.create_check_constraint(
        "chk_sale_igst", "sales", "igst_amount >= 0"
    )

    # Sale item constraints
    op.create_check_constraint(
        "chk_sale_item_taxable",
        "sale_items",
        "taxable_amount >= 0"
    )
    op.create_check_constraint(
        "chk_sale_item_cgst",
        "sale_items",
        "cgst_amount >= 0"
    )
    op.create_check_constraint(
        "chk_sale_item_sgst",
        "sale_items",
        "sgst_amount >= 0"
    )
    op.create_check_constraint(
        "chk_sale_item_igst",
        "sale_items",
        "igst_amount >= 0"
    )
    op.create_check_constraint(
        "chk_sale_item_total",
        "sale_items",
        "total_amount >= 0"
    )


def downgrade():
    op.drop_constraint(
        "chk_sale_item_total", "sale_items", type_="check"
    )
    op.drop_constraint(
        "chk_sale_item_igst", "sale_items", type_="check"
    )
    op.drop_constraint(
        "chk_sale_item_sgst", "sale_items", type_="check"
    )
    op.drop_constraint(
        "chk_sale_item_cgst", "sale_items", type_="check"
    )
    op.drop_constraint(
        "chk_sale_item_taxable", "sale_items", type_="check"
    )

    op.drop_constraint(
        "chk_sale_igst", "sales", type_="check"
    )
    op.drop_constraint(
        "chk_sale_sgst", "sales", type_="check"
    )
    op.drop_constraint(
        "chk_sale_cgst", "sales", type_="check"
    )
    op.drop_constraint(
        "chk_sale_tax_type", "sales", type_="check"
    )

    op.alter_column(
        "sales",
        "tax_type",
        existing_type=sa.String(length=12),
        type_=sa.String(length=10),
        existing_nullable=False
    )