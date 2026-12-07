import { ThemePreset } from '../types/cms';

export interface JournalThemeTokens {
  pageBg: string;
  surfaceBg: string;
  surfaceAltBg: string;
  mastheadBg: string;
  mastheadText: string;
  mastheadSubtext: string;
  navBg: string;
  navText: string;
  navActiveBorder: string;
  breakingBg: string;
  breakingText: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentText: string;
  borderRule: string;
  borderStrong: string;
  darkBandBg: string;
  darkBandText: string;
  footerBg: string;
  footerText: string;
  isDark: boolean;
}

export const JOURNAL_THEMES: Record<
  'atlantico' | 'salmone' | 'smeraldo' | 'bordeaux',
  JournalThemeTokens
> = {
  atlantico: {
    pageBg: 'bg-[#DCE4EC]',
    surfaceBg: 'bg-[#F3F6F9]',
    surfaceAltBg: 'bg-[#CFDAE5]',
    mastheadBg: 'bg-[#16324F]',
    mastheadText: 'text-[#F4F7FA]',
    mastheadSubtext: 'text-[#B5C7D9]',
    navBg: 'bg-[#CFD9E4]',
    navText: 'text-[#16324F]',
    navActiveBorder: 'border-[#1D4ED8] text-[#0F2338]',
    breakingBg: 'bg-[#1E40AF]',
    breakingText: 'text-white',
    textPrimary: 'text-[#102030]',
    textSecondary: 'text-[#314459]',
    textMuted: 'text-[#55697D]',
    accentText: 'text-[#1D4ED8]',
    borderRule: 'border-[#B9C7D6]',
    borderStrong: 'border-[#16324F]',
    darkBandBg: 'bg-[#132940]',
    darkBandText: 'text-[#F0F5FA]',
    footerBg: 'bg-[#132940]',
    footerText: 'text-[#B5C7D9]',
    isDark: false,
  },
  salmone: {
    pageBg: 'bg-[#EED2C2]',
    surfaceBg: 'bg-[#F8E5DA]',
    surfaceAltBg: 'bg-[#E4C0AC]',
    mastheadBg: 'bg-[#2B2523]',
    mastheadText: 'text-[#FDF3EC]',
    mastheadSubtext: 'text-[#D6BEB1]',
    navBg: 'bg-[#E5C4B2]',
    navText: 'text-[#2B2523]',
    navActiveBorder: 'border-[#9A3412] text-[#1F1A18]',
    breakingBg: 'bg-[#9A3412]',
    breakingText: 'text-[#FFF7F2]',
    textPrimary: 'text-[#231D1B]',
    textSecondary: 'text-[#4A3D38]',
    textMuted: 'text-[#705D56]',
    accentText: 'text-[#9A3412]',
    borderRule: 'border-[#CFA995]',
    borderStrong: 'border-[#3B2E2A]',
    darkBandBg: 'bg-[#2B2523]',
    darkBandText: 'text-[#FAF0EA]',
    footerBg: 'bg-[#2B2523]',
    footerText: 'text-[#D6BEB1]',
    isDark: false,
  },
  smeraldo: {
    pageBg: 'bg-[#D6E2D8]',
    surfaceBg: 'bg-[#EDF3EE]',
    surfaceAltBg: 'bg-[#C4D5C7]',
    mastheadBg: 'bg-[#143528]',
    mastheadText: 'text-[#F1F7F2]',
    mastheadSubtext: 'text-[#AFC9B7]',
    navBg: 'bg-[#C7D8CA]',
    navText: 'text-[#143528]',
    navActiveBorder: 'border-[#15803D] text-[#0E261D]',
    breakingBg: 'bg-[#166534]',
    breakingText: 'text-white',
    textPrimary: 'text-[#11241B]',
    textSecondary: 'text-[#314A3E]',
    textMuted: 'text-[#526D60]',
    accentText: 'text-[#15803D]',
    borderRule: 'border-[#AEC3B2]',
    borderStrong: 'border-[#143528]',
    darkBandBg: 'bg-[#122E23]',
    darkBandText: 'text-[#EEF5EF]',
    footerBg: 'bg-[#122E23]',
    footerText: 'text-[#AFC9B7]',
    isDark: false,
  },
  bordeaux: {
    pageBg: 'bg-[#E6DDD0]',
    surfaceBg: 'bg-[#F4EEE4]',
    surfaceAltBg: 'bg-[#D8CCBA]',
    mastheadBg: 'bg-[#6B131C]',
    mastheadText: 'text-[#FDF7F0]',
    mastheadSubtext: 'text-[#E5C3C7]',
    navBg: 'bg-[#DDD1BF]',
    navText: 'text-[#3D1015]',
    navActiveBorder: 'border-[#881337] text-[#3D1015]',
    breakingBg: 'bg-[#4C0D14]',
    breakingText: 'text-[#FDF7F0]',
    textPrimary: 'text-[#241315]',
    textSecondary: 'text-[#4A3235]',
    textMuted: 'text-[#6E5457]',
    accentText: 'text-[#881337]',
    borderRule: 'border-[#C8B9A6]',
    borderStrong: 'border-[#6B131C]',
    darkBandBg: 'bg-[#3D1015]',
    darkBandText: 'text-[#FAF3EC]',
    footerBg: 'bg-[#3D1015]',
    footerText: 'text-[#E5C3C7]',
    isDark: false,
  },
};

export function getThemeTokens(preset?: ThemePreset): JournalThemeTokens {
  if (preset === 'salmone' || preset === 'smeraldo' || preset === 'bordeaux' || preset === 'atlantico') {
    return JOURNAL_THEMES[preset];
  }
  return JOURNAL_THEMES.atlantico;
}
