create table "catalogue"."nic_code" (
  "edition"     text not null,
  "leaf"        text not null,
  "wording"     text not null,
  "parent_leaf" text,
  "retired_on"  date,
  constraint "ck_nic_code_b8e32c80" check ((parent_leaf <> leaf)),
  constraint "nic_code_pkey" primary key (edition, leaf),
  constraint "nic_code_edition_parent_leaf_fkey" foreign key (edition, parent_leaf) references catalogue.nic_code(edition, leaf) deferrable initially deferred
);

alter table "catalogue"."nic_code"
  owner to "set_owner";

grant select on table "catalogue"."nic_code" to "app", "platform";

grant delete, insert, select, update on table "catalogue"."nic_code" to "publisher";
