"""Create the initial Farmova tables."""

from alembic import op

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
CREATE TABLE diseases (
    code VARCHAR(100) NOT NULL, 
    name VARCHAR(150) NOT NULL, 
    description TEXT NOT NULL, 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (code)
)
    """)
    op.execute("""
CREATE TABLE users (
    email VARCHAR(254) NOT NULL, 
    password_hash VARCHAR(128) NOT NULL, 
    token_version INTEGER DEFAULT '0' NOT NULL, 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (email)
)
    """)
    op.execute("""
CREATE TABLE chat_history (
    user_id INTEGER NOT NULL, 
    question TEXT NOT NULL, 
    answer TEXT, 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
)
    """)
    op.execute("CREATE INDEX ix_chat_history_user_id ON chat_history (user_id)")
    op.execute("""
CREATE TABLE farmer_profiles (
    user_id INTEGER NOT NULL, 
    display_name VARCHAR(100) NOT NULL, 
    region VARCHAR(120), 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (user_id), 
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
)
    """)
    op.execute("""
CREATE TABLE farms (
    user_id INTEGER NOT NULL, 
    name VARCHAR(100) NOT NULL, 
    latitude DOUBLE PRECISION NOT NULL, 
    longitude DOUBLE PRECISION NOT NULL, 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    CHECK (latitude BETWEEN -90 AND 90), 
    CHECK (longitude BETWEEN -180 AND 180), 
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
)
    """)
    op.execute("CREATE INDEX ix_farms_user_id ON farms (user_id)")
    op.execute("""
CREATE TABLE treatments (
    disease_id INTEGER NOT NULL, 
    title VARCHAR(150) NOT NULL, 
    instructions TEXT NOT NULL, 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(disease_id) REFERENCES diseases (id) ON DELETE CASCADE
)
    """)
    op.execute("CREATE INDEX ix_treatments_disease_id ON treatments (disease_id)")
    op.execute("""
CREATE TABLE crops (
    farm_id INTEGER NOT NULL, 
    name VARCHAR(100) NOT NULL, 
    variety VARCHAR(100), 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    FOREIGN KEY(farm_id) REFERENCES farms (id) ON DELETE CASCADE
)
    """)
    op.execute("CREATE INDEX ix_crops_farm_id ON crops (farm_id)")
    op.execute("""
CREATE TABLE farm_zones (
    farm_id INTEGER NOT NULL, 
    name VARCHAR(100) NOT NULL, 
    area_hectares DOUBLE PRECISION NOT NULL, 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (farm_id, name), 
    CHECK (area_hectares > 0), 
    FOREIGN KEY(farm_id) REFERENCES farms (id) ON DELETE CASCADE
)
    """)
    op.execute("CREATE INDEX ix_farm_zones_farm_id ON farm_zones (farm_id)")
    op.execute("""
CREATE TABLE weather_records (
    farm_id INTEGER NOT NULL, 
    observed_at TIMESTAMP WITH TIME ZONE NOT NULL, 
    temperature DOUBLE PRECISION NOT NULL, 
    humidity DOUBLE PRECISION NOT NULL, 
    rainfall DOUBLE PRECISION NOT NULL, 
    wind_speed DOUBLE PRECISION NOT NULL, 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    UNIQUE (farm_id, observed_at), 
    FOREIGN KEY(farm_id) REFERENCES farms (id) ON DELETE CASCADE
)
    """)
    op.execute("CREATE INDEX ix_weather_records_farm_id ON weather_records (farm_id)")
    op.execute("""
CREATE TABLE risk_alerts (
    zone_id INTEGER NOT NULL, 
    severity VARCHAR(10) NOT NULL, 
    message TEXT NOT NULL, 
    acknowledged BOOLEAN DEFAULT 'false' NOT NULL, 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    CHECK (severity IN ('low', 'medium', 'high')), 
    FOREIGN KEY(zone_id) REFERENCES farm_zones (id) ON DELETE CASCADE
)
    """)
    op.execute("CREATE INDEX ix_risk_alerts_zone_id ON risk_alerts (zone_id)")
    op.execute("""
CREATE TABLE scans (
    user_id INTEGER NOT NULL, 
    crop_id INTEGER, 
    disease_id INTEGER, 
    label VARCHAR(100) NOT NULL, 
    confidence DOUBLE PRECISION NOT NULL, 
    id SERIAL NOT NULL, 
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
    PRIMARY KEY (id), 
    CHECK (confidence BETWEEN 0 AND 1), 
    FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
    FOREIGN KEY(crop_id) REFERENCES crops (id) ON DELETE SET NULL, 
    FOREIGN KEY(disease_id) REFERENCES diseases (id) ON DELETE SET NULL
)
    """)
    op.execute("CREATE INDEX ix_scans_crop_id ON scans (crop_id)")
    op.execute("CREATE INDEX ix_scans_disease_id ON scans (disease_id)")
    op.execute("CREATE INDEX ix_scans_user_id ON scans (user_id)")


def downgrade():
    op.drop_table("scans")
    op.drop_table("risk_alerts")
    op.drop_table("weather_records")
    op.drop_table("farm_zones")
    op.drop_table("crops")
    op.drop_table("treatments")
    op.drop_table("farms")
    op.drop_table("farmer_profiles")
    op.drop_table("chat_history")
    op.drop_table("users")
    op.drop_table("diseases")
