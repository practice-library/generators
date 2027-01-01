create role shelf_owner nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role reader nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create role editor nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant reader to editor;
