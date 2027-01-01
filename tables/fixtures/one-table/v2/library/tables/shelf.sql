create table "library"."shelf" (
  "series"      text not null,
  "code"        text not null,
  "label"       text not null,
  "parent_code" text,
  "closed_on"   date,
  constraint "ck_shelf_parent" check ((parent_code <> code)),
  constraint "shelf_pkey" primary key (series, code),
  constraint "shelf_series_parent_code_fkey" foreign key (series, parent_code) references library.shelf(series, code) deferrable initially deferred
);

alter table "library"."shelf"
  owner to "shelf_owner";

grant select on table "library"."shelf" to "reader";

grant delete, insert, select, update on table "library"."shelf" to "editor";
