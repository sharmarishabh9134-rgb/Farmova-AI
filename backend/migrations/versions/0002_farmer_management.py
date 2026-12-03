"""Add farmer registration and farm and crop management fields."""

import sqlalchemy as sa
from alembic import op

revision = "0002_farmer_management"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("farmer_profiles", sa.Column("phone_number", sa.String(16), nullable=True))
    op.add_column("farmer_profiles", sa.Column("preferred_language", sa.String(35), nullable=True))
    op.add_column("farms", sa.Column("location", sa.String(200), nullable=True))
    op.add_column("farms", sa.Column("total_land_area", sa.Float(), nullable=True))
    op.add_column("farms", sa.Column("land_area_unit", sa.String(20), nullable=True))
    op.add_column("farms", sa.Column("soil_type", sa.String(100), nullable=True))
    op.add_column("farms", sa.Column("description", sa.Text(), nullable=True))
    op.add_column("crops", sa.Column("planting_date", sa.Date(), nullable=True))
    op.add_column("crops", sa.Column("expected_harvest_date", sa.Date(), nullable=True))
    op.add_column("crops", sa.Column("cultivated_area", sa.Float(), nullable=True))
    op.add_column("crops", sa.Column("status", sa.String(20), nullable=True))

    op.create_check_constraint("ck_profile_phone", "farmer_profiles", "phone_number ~ '^[+][1-9][0-9]{7,14}$'")
    op.create_check_constraint(
        "ck_profile_language", "farmer_profiles", "preferred_language ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$'"
    )
    op.create_check_constraint(
        "ck_farm_land_area", "farms",
        "(total_land_area IS NULL AND land_area_unit IS NULL) OR "
        "(total_land_area > 0 AND total_land_area < 'Infinity'::double precision "
        "AND total_land_area IS NOT NULL AND land_area_unit IN ('hectare', 'acre', 'square_meter') "
        "AND land_area_unit IS NOT NULL)",
    )
    op.create_check_constraint("ck_crop_dates", "crops", "expected_harvest_date >= planting_date")
    op.create_check_constraint(
        "ck_crop_area", "crops", "cultivated_area > 0 AND cultivated_area < 'Infinity'::double precision"
    )
    op.create_check_constraint(
        "ck_crop_status", "crops", "status IN ('planned', 'planted', 'growing', 'harvested', 'failed')"
    )


def downgrade():
    for table, constraints, columns in (
        ("crops", ("ck_crop_status", "ck_crop_area", "ck_crop_dates"),
         ("status", "cultivated_area", "expected_harvest_date", "planting_date")),
        ("farms", ("ck_farm_land_area",),
         ("description", "soil_type", "land_area_unit", "total_land_area", "location")),
        ("farmer_profiles", ("ck_profile_language", "ck_profile_phone"),
         ("preferred_language", "phone_number")),
    ):
        for constraint in constraints:
            op.drop_constraint(constraint, table, type_="check")
        for column in columns:
            op.drop_column(table, column)
