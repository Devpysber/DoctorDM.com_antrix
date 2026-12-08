import {
  Activity,
  Baby,
  Bone,
  Brain,
  Ear,
  Eye,
  HeartPulse,
  Leaf,
  type LucideIcon,
  MessageCircleHeart,
  Salad,
  Scissors,
  Smile,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  cardiology: HeartPulse,
  dermatology: Sparkles,
  'general-dentistry': Smile,
  orthodontics: Smile,
  orthopaedics: Bone,
  paediatrics: Baby,
  neurology: Brain,
  ophthalmology: Eye,
  physiotherapy: Activity,
  ent: Ear,
  psychiatry: MessageCircleHeart,
  'clinical-psychology': MessageCircleHeart,
  'nutrition-dietetics': Salad,
  ayurveda: Leaf,
  homoeopathy: Leaf,
  'general-surgery': Scissors,
  'obstetrics-gynaecology': Users,
};

export function SpecialtyIcon({ slug, className }: { slug: string; className?: string }) {
  const Icon = ICONS[slug] ?? Stethoscope;
  return <Icon className={className} aria-hidden="true" />;
}
