import { redirect } from 'next/navigation';

/** Offers are managed in Recruitment. */
export default function OnboardingOfferRedirect() {
  redirect('/hr/recruitment/offers');
}
