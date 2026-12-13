CREATE ROLE IF NOT EXISTS 'dealership_backend_role', 'dealership_reader_role';
GRANT SELECT ON dealership.* TO 'dealership_reader_role';
GRANT SELECT, INSERT, UPDATE, DELETE ON dealership.* TO 'dealership_backend_role';
GRANT EXECUTE ON PROCEDURE dealership.assert_integrity TO 'dealership_backend_role';
GRANT EXECUTE ON PROCEDURE dealership.required_replacements TO 'dealership_backend_role';
