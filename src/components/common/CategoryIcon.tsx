import React from 'react';
import {
  Utensils,
  Bus,
  BookOpen,
  Gamepad2,
  ShoppingBag,
  Receipt,
  HeartPulse,
  HelpCircle,
} from 'lucide-react';
import type { ExpenseCategory } from '../../types';

interface CategoryIconProps {
  category: ExpenseCategory;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  category,
  className = 'w-4 h-4',
}) => {
  switch (category) {
    case 'Food':
      return <Utensils className={className} />;
    case 'Travel':
      return <Bus className={className} />;
    case 'Study':
      return <BookOpen className={className} />;
    case 'Entertainment':
      return <Gamepad2 className={className} />;
    case 'Shopping':
      return <ShoppingBag className={className} />;
    case 'Bills':
      return <Receipt className={className} />;
    case 'Health':
      return <HeartPulse className={className} />;
    default:
      return <HelpCircle className={className} />;
  }
};
