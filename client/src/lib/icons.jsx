import { ArrowDownUp, ArrowUpDown, Barcode, Boxes, Camera, Combine, Crop, Diff, Eraser, EyeOff, File, FileCheck, FileDown, FileImage, FileMinus, FileOutput, FileSearch, FileSpreadsheet, FileText, FileType, FileType2, FlipHorizontal, FormInput, Globe, GraduationCap, Grid3x3, Hash, IdCard, Image, Images, Lock, LockOpen, Maximize, MessagesSquare, Minimize2, PenLine, PenSquare, Presentation, QrCode, Repeat, RotateCw, ScanBarcode, ScanLine, ScanText, Scissors, ShieldOff, SlidersHorizontal, Sparkles, Stamp, Table, Table2, Type, Wrench, ZoomIn } from 'lucide-react';

// Curated icon map: importing only these keeps the bundle small (no 'import *').
// Add a name here when you use a new icon in the tool registry.
const ICONS = { ArrowDownUp, ArrowUpDown, Barcode, Boxes, Camera, Combine, Crop, Diff, Eraser, EyeOff, File, FileCheck, FileDown, FileImage, FileMinus, FileOutput, FileSearch, FileSpreadsheet, FileText, FileType, FileType2, FlipHorizontal, FormInput, Globe, GraduationCap, Grid3x3, Hash, IdCard, Image, Images, Lock, LockOpen, Maximize, MessagesSquare, Minimize2, PenLine, PenSquare, Presentation, QrCode, Repeat, RotateCw, ScanBarcode, ScanLine, ScanText, Scissors, ShieldOff, SlidersHorizontal, Sparkles, Stamp, Table, Table2, Type, Wrench, ZoomIn };

export function ToolIcon({ name, className = 'h-5 w-5', ...rest }) {
  const Cmp = ICONS[name] || File;
  return <Cmp className={className} aria-hidden="true" {...rest} />;
}
