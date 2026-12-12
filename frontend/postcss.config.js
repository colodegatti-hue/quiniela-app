// Modo claro / oscuro elegible: convierte los "@media (prefers-color-scheme: dark)"
// para que también respondan a <html class="oscuro"> o <html class="claro">.
import temaOscuro from 'postcss-dark-theme-class';

export default {
  plugins: [temaOscuro({ darkSelector: '.oscuro', lightSelector: '.claro' })],
};
