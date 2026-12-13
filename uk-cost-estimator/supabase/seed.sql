-- Seed: 15 high-intent UK home improvement / trade cost topics.
-- Safe to re-run: existing slugs are left untouched.
insert into public.topic_queue (slug, project_title, category) values
  ('boiler-replacement-cost',            'Combi Boiler Replacement Cost',                 'Heating'),
  ('consumer-unit-replacement-cost',     'Consumer Unit (Fuse Box) Replacement Cost',     'Electrical'),
  ('house-rewire-cost',                  'Full House Rewire Cost',                         'Electrical'),
  ('ev-charger-installation-cost',       'Home EV Charger Installation Cost',             'Electrical'),
  ('bathroom-refit-cost',                'Bathroom Refit Cost',                            'Bathrooms'),
  ('kitchen-fitting-cost',               'Kitchen Fitting Cost',                           'Kitchens'),
  ('roof-replacement-cost',              'Pitched Roof Replacement Cost',                  'Roofing'),
  ('flat-roof-replacement-cost',         'Flat Roof Replacement Cost',                     'Roofing'),
  ('single-storey-extension-cost',       'Single-Storey Rear Extension Cost',              'Extensions'),
  ('loft-conversion-cost',               'Loft Conversion Cost',                           'Extensions'),
  ('patio-installation-cost',            'Patio Installation Cost',                        'Landscaping'),
  ('garden-fencing-cost',                'Garden Fence Installation Cost',                 'Landscaping'),
  ('unvented-cylinder-installation-cost','Unvented Hot Water Cylinder Installation Cost',  'Plumbing'),
  ('laminate-flooring-fitting-cost',     'Laminate Flooring Fitting Cost',                 'Flooring'),
  ('damp-proofing-cost',                 'Rising Damp Treatment Cost',                     'Structural & Damp')
on conflict (slug) do nothing;
