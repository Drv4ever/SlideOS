import { motion } from 'framer-motion';

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1];

/**
 * Single scroll-triggered reveal block for headings, copy, or standalone panels.
 */
export function RevealBlock({ children, delay = 0, y = 24, className = '' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.5, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Parent container that staggers child RevealItem elements sequentially on scroll.
 */
export function RevealGroup({
  children,
  stagger = 0.09,
  delayChildren = 0.06,
  className = '',
  useImmediate = false,
}) {
  const variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: stagger,
        delayChildren,
      },
    },
  };

  if (useImmediate) {
    return (
      <motion.div
        variants={variants}
        initial="hidden"
        animate="visible"
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={variants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.12 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Child item orchestrated inside RevealGroup for interval-by-interval entrances.
 */
export function RevealItem({ children, y = 20, className = '' }) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.45, ease: EASE_OUT_EXPO },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
