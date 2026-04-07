
import React from 'react';
import { motion } from 'framer-motion';

interface ProgressBarProps {
  progress: number; // 0 to 100
  height?: string;
  className?: string;
}

const ProgressBar: React.FC<ProgressBarProps> = ({ progress, height = 'h-3', className = '' }) => {
  const normalizedProgress = Math.max(0, Math.min(100, progress));

  return (
    <div className={`w-full bg-slate-700 rounded-full ${height} overflow-hidden ${className}`}>
      <motion.div
        className="bg-gradient-to-r from-primary-light to-primary h-full rounded-full"
        initial={{ width: '0%' }}
        animate={{ width: `${normalizedProgress}%` }}
        transition={{ duration: 0.8, ease: 'easeInOut' }}
      />
    </div>
  );
};

export default ProgressBar;
