-- Service details managed from admin: portfolio image and preparation
-- instructions shown to customers before their appointment.
alter table services add column if not exists image_url text;
alter table services add column if not exists preparation_instructions text;
comment on column services.image_url is 'Optional image of Tiffe''s own work for this service. Null shows a labelled placeholder, never stock presented as her work.';
comment on column services.preparation_instructions is 'What the customer should do or bring before the appointment. Shown on the service card and booking confirmation.';
