"""Store farm context and private images on successful scans."""

import sqlalchemy as sa
from alembic import op

revision = "0003_detection_scans"
down_revision = "0002_farmer_management"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("scans", sa.Column("farm_id", sa.Integer(), nullable=True))
    op.add_column("scans", sa.Column("crop_name", sa.String(100), nullable=True))
    op.add_column("scans", sa.Column("predicted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("scans", sa.Column("image_payload", sa.LargeBinary(), nullable=True))
    op.create_foreign_key("fk_scans_farm", "scans", "farms", ["farm_id"], ["id"], ondelete="SET NULL")
    op.create_index("ix_scans_farm_id", "scans", ["farm_id"])
    op.create_check_constraint(
        "ck_scans_image_size", "scans",
        "image_payload IS NULL OR octet_length(image_payload) BETWEEN 1 AND 5242880",
    )


def downgrade():
    op.drop_constraint("ck_scans_image_size", "scans", type_="check")
    op.drop_index("ix_scans_farm_id", table_name="scans")
    op.drop_constraint("fk_scans_farm", "scans", type_="foreignkey")
    op.drop_column("scans", "image_payload")
    op.drop_column("scans", "predicted_at")
    op.drop_column("scans", "crop_name")
    op.drop_column("scans", "farm_id")
