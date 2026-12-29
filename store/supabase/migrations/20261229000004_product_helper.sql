-- A person who adds products and sees nothing else of the business. On its own, because a new role can only be used after it is saved.
alter type public.staff_role add value if not exists 'lister';
