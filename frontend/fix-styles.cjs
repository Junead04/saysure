const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, 'src');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(function(file) {
    file = path.join(dir, file);
    const stat = fs.statSync(file);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(file));
    } else {
      if (file.endsWith('.jsx') || file.endsWith('.js')) {
        results.push(file);
      }
    }
  });
  return results;
}

const files = walk(srcDir);

files.forEach(function(file) {
  let content = fs.readFileSync(file, 'utf8');
  let original = content;

  // Backgrounds
  content = content.replace(/background: 'rgba\(15,20,40,0\.5\)'/g, "background: 'var(--color-bg-input)'");
  content = content.replace(/background: 'rgba\(36,41,61,0\.5\)'/g, "background: 'var(--color-bg-input)'");
  
  // Borders
  content = content.replace(/rgba\(42,48,80,0\.3\)/g, 'var(--color-border)');
  content = content.replace(/rgba\(42,48,80,0\.5\)/g, 'var(--color-border)');
  content = content.replace(/rgba\(42,48,80,0\.8\)/g, 'var(--color-border)');

  // White text / colors to primary text
  content = content.replace(/color: 'white'/g, "color: 'var(--color-text-primary)'");
  content = content.replace(/color="white"/g, 'color="var(--color-text-primary)"');
  
  // Specific exceptions where white is needed (e.g., primary buttons, accents)
  // Our CSS handles primary buttons now.

  content = content.replace(/var\(--gradient-primary\)/g, 'var(--color-accent)');
  content = content.replace(/rgba\(99,102,241,0\.06\)/g, 'var(--color-accent-light)');
  content = content.replace(/rgba\(99,102,241,0\.04\)/g, 'var(--color-accent-light)');
  content = content.replace(/rgba\(99,102,241,0\.08\)/g, 'var(--color-accent-light)');
  content = content.replace(/rgba\(99,102,241,0\.12\)/g, 'var(--color-accent-light)');
  content = content.replace(/rgba\(99,102,241,0\.15\)/g, 'var(--color-accent-medium)');
  content = content.replace(/rgba\(99,102,241,0\.3\)/g, 'var(--color-border)');
  content = content.replace(/rgba\(34,197,94,0\.15\)/g, 'var(--color-success-light)');
  content = content.replace(/rgba\(34,197,94,0\.12\)/g, 'var(--color-success-light)');
  content = content.replace(/rgba\(239,68,68,0\.3\)/g, 'var(--color-danger-light)');
  content = content.replace(/rgba\(168,85,247,0\.12\)/g, 'var(--color-info-light)');
  content = content.replace(/rgba\(168,85,247,0\.08\)/g, 'var(--color-info-light)');
  content = content.replace(/rgba\(6,182,212,0\.12\)/g, 'var(--color-info-light)');
  content = content.replace(/rgba\(245,158,11,0\.12\)/g, 'var(--color-warning-light)');
  
  content = content.replace(/rgba\(255,255,255,0\.02\)/g, 'var(--color-bg-card-hover)');
  content = content.replace(/rgba\(255,255,255,0\.05\)/g, 'var(--color-bg-input)');
  content = content.replace(/rgba\(255,255,255,0\.1\)/g, 'var(--color-border)');
  
  content = content.replace(/#a855f7/g, 'var(--color-info)');
  content = content.replace(/#64748b/g, 'var(--color-text-muted)');
  
  // Hardcoded dark bg
  content = content.replace(/background: '#0B0F19'/g, "background: 'var(--color-bg-primary)'");
  content = content.replace(/background: 'rgba\(10,15,30,0\.8\)'/g, "background: 'var(--color-bg-primary)'");
  content = content.replace(/background: '#0F1428'/g, "background: 'var(--color-bg-secondary)'");

  if (content !== original) {
    fs.writeFileSync(file, content, 'utf8');
    console.log('Updated: ' + path.relative(srcDir, file));
  }
});
