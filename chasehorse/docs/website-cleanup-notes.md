# Website clean-up notes

Reference list from a review of the public website (`src/website/`) on 2026-11-30.
Nothing below has been changed yet.

## Sections built but not shown on any page

| Section | What it shows | File |
|---|---|---|
| Featured Enterprise Services | Home page block highlighting top services | `features/home/FeaturedServicesSection.tsx` |
| Why Enterprises Trust GELP | 3 benefit cards (Technology Integration, Flexible Finance, Skilled Resources) | `features/home/PlatformBenefitsSection.tsx` |
| Who we are | About-the-company block | `features/home/WhoWeAre.tsx` + `data/whoWeAre.data.ts` |
| Why GELP | Platform explainer cards ("Elastic Platform Architecture"…) | `features/home/WhyGelp.tsx` + `data/whyGelp.data.ts` |
| Who we are + Why GELP | Wrapper combining the two above | `features/home/WhoWeAreAndGelpSection.tsx` |
| Verified contact bar | Contact strip with CHASEHORSE name and e-mail | `features/home/VerifiedContactBar.tsx` |
| "Route Not Found" page | Website 404 page (the app uses `pages/AccessDenied` `NotFound` instead) | `features/home/NotFoundPage.tsx` |

Unused behind-the-scenes code (not visible to visitors):

- `data/pricing.ts`: service price list, marked in the file as unapproved sample data
- `components/solution-builder/ThemeSwitcher.tsx` + `useTheme.ts`: light/dark switch for the solution builder
- `components/enquiries/EnquiryContactFields.tsx`: older name/phone/company form block

## Pages that exist but nothing links to

- `/careers/on-field`: "On-field Logistics Leads" page with operations job list; not in the Careers menu or on `/careers`
- `/hse-shop/shop`: works, but every link uses `/hse-shop`
- `/hse-shop/cart`, `/hse-shop/checkout`, `/hse-shop/order-confirmation`, `/hse-shop/track-order`: all just render the normal shop page (the cart is a side drawer)
- `/careers/<anything>`: any unknown slug shows the Careers landing page instead of "not found"
- `/partners/transportation`, `/partners/terminal-space`: redirect to `/partners/network` (fine)

## Duplicate buttons

- **Partners (`/partners`)**: the banner has *Complete Partner Onboarding Form*, *Join Partner WhatsApp Desk* and *Contact Us*; the black "Have questions or want to partner with us?" box right below repeats all three. Two more buttons further down (*Partner Application Form*, *Apply now*, *List Your Terminal Space*) also go to `/partners/apply`.
- **Solutions › Partner Ecosystem (`/solutions/ecosystem`)**: *Apply as a Partner* in the banner and another `/partners/apply` button in the body.
- Not duplicates (only one shows at a time): header *Login* (desktop vs. phone menu), home *Add to Builder* (desktop vs. phone), shop/solutions back links on not-found states.

## Duplicate content

- *Shippers & Manufacturers* card text is repeated on Solutions › Sectors, Solutions › Partner Ecosystem and `/solutions`; the transporter card text is shared too.
- "Over 40% of our zonal leadership began as on-ground dock leads": on both Culture & Benefits and Graduate Trainee Program.
- "Data Science & Machine Learning" is listed as a sub-service in both Tier 2 and Tier 3.

## Duplicate files

- `public/chasehorse logiworx logo.jpg` = `public/chasehorse-logiworkx-logo.jpg` (identical; neither is used; the site uses `chasehorse-logiworkx-logo-v2.png`)
- `public/favicon.svg` = `public/logo-icon.svg` (identical; only `favicon.svg` is used)
- Shop images `/shop/7.jpeg` and `/shop/10.jpeg` are each used by two products (nitrile gloves and chemical splash goggles have no photo of their own yet)
