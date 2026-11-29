from flask import Flask
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from dotenv import load_dotenv
from datetime import timedelta
import os

from .extensions import db, migrate
from .routes.auth import auth_bp
from .routes.category import category_bp
from .routes.product import product_bp
from .routes.inventory import inventory_bp
from .routes.dashboard import dashboard_bp
from .routes.customer import customer_bp
from .routes.sales import sales_bp
load_dotenv()


def create_app():
    app = Flask(__name__)

    # Allow requests from the React development server
    CORS(
    app,
    resources={r"/*": {"origins": "*"}},
    allow_headers=["Content-Type", "Authorization"],
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    supports_credentials=False,
    always_send=True,
    )

    # JWT configuration
    app.config["JWT_SECRET_KEY"] = os.getenv("JWT_SECRET_KEY")
    app.config["JWT_ACCESS_TOKEN_EXPIRES"] = timedelta(days=7)
    JWTManager(app)

    
    # Database configuration
    from sqlalchemy.engine import URL

    mode = os.getenv("DATABASE_MODE", "local").lower()

    if mode == "cloud":
        database_url = URL.create(
            "mysql+pymysql",
            username=os.getenv("CLOUD_DB_USERNAME"),
            password=os.getenv("CLOUD_DB_PASSWORD"),
            host=os.getenv("CLOUD_DB_HOST"),
            port=int(os.getenv("CLOUD_DB_PORT", "11515")),
            database=os.getenv("CLOUD_DB_NAME"),
        )

        app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
    "connect_args": {
        "ssl": {"check_hostname": True}
    },
    "pool_pre_ping": True,
    "pool_recycle": 280,
    "pool_size": 3,
    "max_overflow": 2,
    "pool_timeout": 20,
}

    else:
        database_url = URL.create(
            "mysql+pymysql",
            username=os.getenv("DB_USERNAME"),
            password=os.getenv("DB_PASSWORD"),
            host=os.getenv("DB_HOST"),
            port=3306,
            database=os.getenv("DB_NAME"),
        )

    app.config["SQLALCHEMY_DATABASE_URI"] = database_url


    app.config["SQLALCHEMY_DATABASE_URI"] = database_url
    db.init_app(app)
    migrate.init_app(app, db)

    from .models import Category, Product, User, InventoryTransaction

    @app.route("/home")
    def home():
        return "It is a home page"

    app.register_blueprint(auth_bp)
    app.register_blueprint(category_bp)
    app.register_blueprint(product_bp)
    app.register_blueprint(inventory_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(customer_bp)
    app.register_blueprint(sales_bp)
    return app
