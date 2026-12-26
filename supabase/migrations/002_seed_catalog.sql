-- ============================================================================
-- Muffinns Multi-Brand Platform — Stage 1 Catalog Seed (Non-Destructive)
-- Safe to run multiple times: uses ON CONFLICT DO NOTHING so existing edits
-- or live product prices are never overwritten.
--
-- CURRENCY NOTE:
-- All three brands are configured with default_currency = 'PKR' for Pakistan.
-- Existing Muffinns Caffee & Grill items are seeded in PKR.
-- Existing Muffinns Sweets & Bakers and Papa's Kitchen items preserve their
-- original USD prices exactly as currently shown on the website until you
-- confirm the updated PKR prices.
-- ============================================================================

BEGIN;

-- 1. Seed Brands (3)
INSERT INTO public.brands (slug, name, tagline, phone, email, address, city, logo_url, default_currency, sort_order)
VALUES
  (
    'muffins-sweets-bakers',
    'Muffinns Sweets & Bakers',
    'Artisan bakery, celebration cakes, laminated pastries, and daily sweets.',
    '0331 6567774 / +92 308 6567774',
    'muffinnscafegrill@gmail.com',
    'Model Town A, Bahawalpur, Pakistan',
    'Bahawalpur',
    '/assets/aistudio/muffinns_bakery_basket_dark.png',
    'PKR',
    1
  ),
  (
    'muffins-cafe-grill',
    'Muffinns Caffee & Grill',
    'Comfort food, freshly-baked muffins, and a cozy ambience for friends and family.',
    '0305 8481000',
    'muffinnsfood@gmail.com',
    '3, Block B Faisal Town, Lahore, Pakistan',
    'Lahore',
    '/assets/aistudio/muffinns_cafe_grill_emblem_transparent.png',
    'PKR',
    2
  ),
  (
    'papas-kitchen',
    'Papa''s Kitchen',
    'Smashed burgers, crispy tenders, loaded fries, and hand-spun craft shakes.',
    NULL,
    NULL,
    NULL,
    'Pakistan',
    '/assets/aistudio/papas-kitchen-logo.png',
    'PKR',
    3
  )
ON CONFLICT (slug) DO NOTHING;

-- 2. Seed Categories (10 across 3 brands)
WITH brand_map AS (
  SELECT id, slug FROM public.brands
)
INSERT INTO public.categories (brand_id, slug, name, description, sort_order)
SELECT bm.id, c.slug, c.name, c.description, c.sort_order
FROM (VALUES
  -- Muffinns Sweets & Bakers (3 categories)
  ('muffins-sweets-bakers', 'breads', 'Breads', 'Slow-fermented loaves with a proper crust', 1),
  ('muffins-sweets-bakers', 'pastries', 'Pastries', 'Laminated by hand over two days', 2),
  ('muffins-sweets-bakers', 'sweets', 'Sweets', 'Cakes, buns and tarts for the afternoon', 3),

  -- Muffinns Caffee & Grill (3 categories)
  ('muffins-cafe-grill', 'muffins-cafe', 'Freshly-baked muffins & café', 'Signature warm muffins baked daily alongside artisan cafe favourites.', 1),
  ('muffins-cafe-grill', 'grill-continental', 'From the grill & continental', 'Flame-grilled steaks, sizzling platters, pasta, and stone-baked pizza.', 2),
  ('muffins-cafe-grill', 'starters-fastfood', 'Comfort starters & fastfood', 'Loaded starters, garlic bread, and hearty comfort soups.', 3),

  -- Papa's Kitchen (4 categories)
  ('papas-kitchen', 'smashed-stacks', 'Smashed Stacks', 'Smashed lacy-edge Angus patties on butter-toasted Martin''s potato buns.', 1),
  ('papas-kitchen', 'crisp-tenders', 'Crisp Tenders & Crunch', '24-hour spiced buttermilk brine, hand-dredged twice for maximum crunch.', 2),
  ('papas-kitchen', 'loaded-fries', 'Loaded Fries & Sides', 'Russet potatoes cut thick, fried at two precise temperatures.', 3),
  ('papas-kitchen', 'craft-shakes', 'Craft Shakes & Sweets', 'Hand-spun vanilla bean frozen custard with premium syrups and crunch bits.', 4)
) AS c(brand_slug, slug, name, description, sort_order)
JOIN brand_map bm ON bm.slug = c.brand_slug
ON CONFLICT (brand_id, slug) DO NOTHING;

-- 3. Seed Products (32 existing items across 3 brands — original prices preserved)
WITH cat_map AS (
  SELECT c.id AS category_id, c.brand_id, b.slug AS brand_slug, c.slug AS category_slug
    FROM public.categories c
    JOIN public.brands b ON b.id = c.brand_id
)
INSERT INTO public.products (
  brand_id, category_id, slug, name, description, price, currency, image_url, badge, calories_info, sort_order
)
SELECT
  cm.brand_id,
  cm.category_id,
  p.slug,
  p.name,
  p.description,
  p.price,
  p.currency,
  p.image_url,
  p.badge,
  p.calories_info,
  p.sort_order
FROM (VALUES
  -- --------------------------------------------------------------------------
  -- Muffinns Sweets & Bakers — 9 items (original USD prices preserved)
  -- --------------------------------------------------------------------------
  ('muffins-sweets-bakers', 'breads', 'country-sourdough', 'Country Sourdough', 'Slow-fermented country sourdough loaf with a crisp golden crust.', 9.50, 'USD', 'https://images.unsplash.com/photo-1775591648306-9d1889c0b019?auto=format&fit=crop&w=1600&q=90', NULL, NULL, 1),
  ('muffins-sweets-bakers', 'breads', 'stone-ground-rye', 'Stone-Ground Rye', 'Hearty stone-ground rye loaf baked fresh in small batches.', 10.00, 'USD', 'https://images.unsplash.com/photo-1551888761-382cd30b5da6?auto=format&fit=crop&w=1600&q=90', NULL, NULL, 2),
  ('muffins-sweets-bakers', 'breads', 'walnut-raisin-loaf', 'Walnut & Raisin Loaf', 'Artisan loaf folded with roasted walnuts and plump raisins.', 11.00, 'USD', 'https://images.unsplash.com/photo-1677825948767-5d379d012bda?auto=format&fit=crop&w=1600&q=90', NULL, NULL, 3),

  ('muffins-sweets-bakers', 'pastries', 'butter-croissant', 'Butter Croissant', 'Hand-laminated flaky croissant made with cultured butter.', 4.50, 'USD', 'https://images.unsplash.com/photo-1691480162735-9b91238080f6?auto=format&fit=crop&w=1600&q=90', NULL, NULL, 1),
  ('muffins-sweets-bakers', 'pastries', 'pain-au-chocolat', 'Pain au Chocolat', 'Crisp laminated pastry wrapped around rich dark chocolate batons.', 5.00, 'USD', 'https://images.unsplash.com/photo-1626079451079-3e59d75aebbc?auto=format&fit=crop&w=1600&q=90', NULL, NULL, 2),
  ('muffins-sweets-bakers', 'pastries', 'croissant-box-of-six', 'Croissant Box of Six', 'Box of six freshly baked laminated butter croissants.', 24.00, 'USD', 'https://images.unsplash.com/photo-1700915704616-b455b3679024?auto=format&fit=crop&w=1600&q=90', NULL, NULL, 3),

  ('muffins-sweets-bakers', 'sweets', 'iced-cinnamon-roll', 'Iced Cinnamon Roll', 'Soft spiced cinnamon roll finished with vanilla glaze.', 5.25, 'USD', 'https://images.unsplash.com/photo-1630182266697-92508c01e2d1?auto=format&fit=crop&w=1600&q=90', NULL, NULL, 1),
  ('muffins-sweets-bakers', 'sweets', 'lemon-drizzle-loaf', 'Lemon Drizzle Loaf', 'Tender citrus loaf cake topped with tangy lemon drizzle.', 16.00, 'USD', 'https://images.unsplash.com/photo-1692324161119-9df5ca75973f?auto=format&fit=crop&w=1600&q=90', NULL, NULL, 2),
  ('muffins-sweets-bakers', 'sweets', 'chocolate-babka', 'Chocolate Babka', 'Twisted brioche loaf swirled with rich chocolate filling.', 14.00, 'USD', 'https://images.unsplash.com/photo-1710175515615-32eb62bfba5d?auto=format&fit=crop&w=1600&q=90', NULL, NULL, 3),

  -- --------------------------------------------------------------------------
  -- Muffinns Caffee & Grill — 10 items (PKR prices)
  -- --------------------------------------------------------------------------
  ('muffins-cafe-grill', 'muffins-cafe', 'double-chocolate-fudge-muffin', 'Double chocolate fudge muffin', 'Rich freshly-baked double chocolate fudge muffin.', 450.00, 'PKR', NULL, NULL, NULL, 1),
  ('muffins-cafe-grill', 'muffins-cafe', 'caramel-walnut-artisan-muffin', 'Caramel & walnut artisan muffin', 'Freshly-baked caramel muffin topped with toasted walnuts.', 490.00, 'PKR', NULL, 'New', NULL, 2),
  ('muffins-cafe-grill', 'muffins-cafe', 'classic-blueberry-vanilla-muffin', 'Classic blueberry & vanilla muffin', 'Soft vanilla muffin studded with juicy blueberries.', 420.00, 'PKR', NULL, NULL, NULL, 3),

  ('muffins-cafe-grill', 'grill-continental', 'charcoal-grilled-herb-chicken-steak', 'Charcoal grilled herb chicken steak', 'Flame-seared herb marinated chicken steak served sizzling.', 1850.00, 'PKR', 'https://framerusercontent.com/assets/1t74gjaXHavEke3w6hwnhdnmM7M.png', 'Trending', NULL, 1),
  ('muffins-cafe-grill', 'grill-continental', 'sizzling-beef-pepper-grill-platter', 'Sizzling beef & pepper grill platter', 'Tender grilled beef served with charred peppers and signature sauce.', 2250.00, 'PKR', NULL, 'Trending', NULL, 2),
  ('muffins-cafe-grill', 'grill-continental', 'creamy-alfredo-grilled-chicken-pasta', 'Creamy Alfredo & grilled chicken pasta', 'Fettuccine tossed in creamy Alfredo sauce topped with grilled chicken.', 1590.00, 'PKR', NULL, 'New', NULL, 3),
  ('muffins-cafe-grill', 'grill-continental', 'muffinns-signature-stone-baked-pizza', 'Muffinns signature stone-baked pizza', 'Hand-stretched stone-baked pizza with signature toppings.', 1750.00, 'PKR', NULL, 'Trending', NULL, 4),

  ('muffins-cafe-grill', 'starters-fastfood', 'crispy-loaded-fries-house-dip', 'Crispy loaded fries & house dip', 'Golden loaded fries served with Muffinns house dip.', 790.00, 'PKR', 'https://framerusercontent.com/assets/9LfqUV7z07KIRvU3ArScI55BFHE.png', NULL, NULL, 1),
  ('muffins-cafe-grill', 'starters-fastfood', 'golden-garlic-bread-herb-butter', 'Golden garlic bread & herb butter', 'Toasted golden bread brushed with garlic herb butter.', 650.00, 'PKR', NULL, NULL, NULL, 2),
  ('muffins-cafe-grill', 'starters-fastfood', 'cream-of-mushroom-comfort-soup', 'Cream of mushroom comfort soup', 'Velvety warm cream of mushroom soup.', 750.00, 'PKR', NULL, NULL, NULL, 3),

  -- --------------------------------------------------------------------------
  -- Papa's Kitchen — 13 items (original USD prices preserved)
  -- --------------------------------------------------------------------------
  ('papas-kitchen', 'smashed-stacks', 'the-triple-beast-smash', 'The Triple Beast Smash', 'Triple 3oz lace-crust Angus, triple aged cheddar, dill pickle smack relish, and house griddle sauce.', 13.99, 'USD', 'https://framerusercontent.com/assets/A0ism05yAdFN1FTEE8H9UaybXhE.jpg', 'Bestseller', '980 kcal', 1),
  ('papas-kitchen', 'smashed-stacks', 'smokey-bacon-mac-melt', 'Smokey Bacon Mac Melt', 'Double smash patties, applewood thick bacon, skillet mac crumble, and sweet smoky BBQ relish.', 14.49, 'USD', 'https://framerusercontent.com/assets/tc1vsMOhjdSjbvtxcZRdbldOFRg.jpg', 'Double Smash', '1,120 kcal', 2),
  ('papas-kitchen', 'smashed-stacks', 'truffle-butter-smasher', 'Truffle Butter Smasher', 'Double certified angus, shaved black truffle butter, caramelized cremini caps, and roasted garlic aioli.', 15.29, 'USD', 'https://framerusercontent.com/assets/BYitr9QlbGmb0zbkBXuSJ5nARM4.jpg', 'Truffle Infused', '890 kcal', 3),
  ('papas-kitchen', 'smashed-stacks', 'green-chile-queso-smash', 'Green Chile Queso Smash', 'Double patties drowned in warm Hatch green chile queso, crisp shoestring onions, and smoked jalapeno crema.', 12.99, 'USD', 'https://framerusercontent.com/assets/lzpx4thAOF1IzvB9AoZn7xqPM0M.jpg', 'Hot Relish', '940 kcal', 4),

  ('papas-kitchen', 'crisp-tenders', 'honey-glazed-sesame-tenders', 'Honey Glazed Sesame Tenders', '4 jumbo hand-breaded tenders bathed in spicy wildflower honey, toasted sesame seed crunch & scallions.', 13.99, 'USD', 'https://framerusercontent.com/assets/vQ7QgX2rHOiVu4Uv3GcHGs74cCY.jpg', 'Sweet & Sticky', '780 kcal • 4 Pcs', 1),
  ('papas-kitchen', 'crisp-tenders', 'nashville-hot-dunkers', 'Nashville Hot Dunkers', 'Dunked in authentic cayenne-brown sugar hot grease, topped with pickled cucumber rounds & cooling garlic labneh.', 13.99, 'USD', 'https://framerusercontent.com/assets/tmlYUsDhEc9VhSpoQ2lgyRmfpI.png', 'Extra Fiery', '860 kcal • 4 Pcs', 2),
  ('papas-kitchen', 'crisp-tenders', 'garlic-parmesan-crisp-bites', 'Garlic Parmesan Crisp Bites', 'Tossed in roasted garlic herb tallow butter and blanketed under 24-month aged Reggiano curls.', 13.99, 'USD', 'https://framerusercontent.com/assets/B2hsIfwGt2e46Hk3PcgwLMDTo5U.png', 'Herb Butter', '740 kcal • 4 Pcs', 3),

  ('papas-kitchen', 'loaded-fries', 'golden-cheesy-waffle-tower', 'Golden Cheesy Waffle Tower', 'Deep-groove waffle cuts bathed in aged sharp cheddar sauce, double smoked bacon shards & sour cream.', 13.99, 'USD', 'https://framerusercontent.com/assets/lRG6Gf5MF0h5GdUBC3jv43I.jpg', 'Loaded to the Max', '720 kcal', 1),
  ('papas-kitchen', 'loaded-fries', 'smothered-truffle-bacon-fries', 'Smothered Truffle Bacon Fries', 'Crisp hand-cut fries showered in white truffle oil, shaved parmesan, crisp pancetta crumble & chives.', 12.49, 'USD', 'https://framerusercontent.com/assets/vQ7QgX2rHOiVu4Uv3GcHGs74cCY.jpg', 'Truffle Aioli', '680 kcal', 2),
  ('papas-kitchen', 'loaded-fries', 'firecracker-loaded-dippers', 'Firecracker Loaded Dippers', 'Spicy dusted potato wedges with melted pepper jack queso, pickled jalapenos and cilantro lime crema.', 11.99, 'USD', 'https://framerusercontent.com/assets/tmlYUsDhEc9VhSpoQ2lgyRmfpI.png', 'Spicy Crunch', '640 kcal', 3),

  ('papas-kitchen', 'craft-shakes', 'campfire-smores-malt', 'Campfire S''mores Malt', 'Double Dutch cocoa malt base, honey graham crust swirl, crowned with fresh live-torched campfire marshmallow fluff.', 13.99, 'USD', 'https://framerusercontent.com/assets/LPBoqy78qTGIrf0drMO6PUk9w.jpg', 'Torched Mallow', '830 kcal • 16oz', 1),
  ('papas-kitchen', 'craft-shakes', 'dulce-de-leche-churro-stack', 'Dulce De Leche Churro Stack', 'Caramel custard shake ribboned with Argentine dulce de leche, topped with a fresh warm cinnamon sugar churro.', 13.99, 'USD', 'https://framerusercontent.com/assets/QoMm6ZL5MBT1Edgk64v7pBCsGPA.jpg', 'Warm Churro Incl.', '710 kcal • 16oz', 2),
  ('papas-kitchen', 'craft-shakes', 'salted-pretzel-pb-shake', 'Salted Pretzel Pb Shake', 'Creamy roasted peanut butter folded with crunchy sea salt butter pretzel crumble and fleur de sel caramel.', 13.99, 'USD', 'https://framerusercontent.com/assets/6L6MwdWHXIhm6dlNGY7jXbazEQ.jpg', 'Sweet & Salty', '790 kcal • 16oz', 3)
) AS p(brand_slug, category_slug, slug, name, description, price, currency, image_url, badge, calories_info, sort_order)
JOIN cat_map cm
  ON cm.brand_slug = p.brand_slug
 AND cm.category_slug = p.category_slug
ON CONFLICT (brand_id, slug) DO NOTHING;

COMMIT;
