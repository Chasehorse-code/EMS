-- The rebuilt website forms (GitHub main, Dec 2026) put a full address into the enquiry's city field
-- ("Pickup Location", "Site Location", "Terminal Location"), which overflowed 120 characters.
ALTER TABLE enquiries ALTER COLUMN city TYPE varchar(300);
