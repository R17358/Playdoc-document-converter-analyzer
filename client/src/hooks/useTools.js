import { useQuery } from '@tanstack/react-query';
import { fetchCategories, fetchTools } from '../lib/api.js';

export const useTools = () => useQuery({ queryKey: ['tools'], queryFn: fetchTools, staleTime: 5 * 60_000 });
export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: fetchCategories, staleTime: 5 * 60_000 });
