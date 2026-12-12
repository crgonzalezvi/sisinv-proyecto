#!/bin/sh
mysql --protocol=socket -u root -p"${MYSQL_ROOT_PASSWORD}" <<SQL
CREATE USER IF NOT EXISTS 'usr_usuarios'@'%' IDENTIFIED BY '${DB_USUARIOS_PASSWORD}';
GRANT ALL PRIVILEGES ON db_usuarios.* TO 'usr_usuarios'@'%';

CREATE USER IF NOT EXISTS 'usr_productos'@'%' IDENTIFIED BY '${DB_PRODUCTOS_PASSWORD}';
GRANT ALL PRIVILEGES ON db_productos.* TO 'usr_productos'@'%';

CREATE USER IF NOT EXISTS 'usr_inventario'@'%' IDENTIFIED BY '${DB_INVENTARIO_PASSWORD}';
GRANT ALL PRIVILEGES ON db_inventario.* TO 'usr_inventario'@'%';

FLUSH PRIVILEGES;
SQL
