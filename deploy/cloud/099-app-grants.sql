-- mysql:8.4's first-volume initializer grants ALL on MYSQL_DATABASE.
-- Immediately narrow the account after the schema has been provisioned.
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'yike_auth'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `yike_auth`.* TO 'yike_auth'@'%';
