create schema "catalogue" authorization "set_owner";

grant usage
  on schema "catalogue"
  to "app_login", "app", "books_writer", "entitlement_award", "entitlement_stop", "gate", "logged_reader", "platform", "publisher", "system", "trust_writer", "worker";
