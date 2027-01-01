create schema "library" authorization "shelf_owner";

grant usage
  on schema "library"
  to "reader", "editor";
