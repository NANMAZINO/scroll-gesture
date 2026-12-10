<div align="center">

<img src="icons/icon-128.png" width="72" height="72" alt="Icono de Scroll Gesture" />

# Scroll Gesture

**Gestos rápidos con clic derecho y zoom sin alterar el diseño para navegadores Chromium.**

![Manifest V3](https://img.shields.io/badge/Manifest-V3-1557b0?style=flat-square)
![Version](https://img.shields.io/badge/Version-1.1.0-2d6a4f?style=flat-square)
![Permissions](https://img.shields.io/badge/Permissions-storage%20only-495057?style=flat-square)
![Languages](https://img.shields.io/badge/UI-EN%20%7C%20KO%20%7C%20JA%20%7C%20ZH%20%7C%20ES%20%7C%20DE-6c757d?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-0f766e?style=flat-square)

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | **Español** | [Deutsch](README.de.md)

</div>

---

## Aspectos destacados

- **Gestos con clic derecho**: Desplázate, navega por el historial y gestiona pestañas con 10 patrones personalizables.
- **Zoom sin alterar el diseño**: Zoom fluido con `Ctrl + rueda` (del 50% al 300%) centrado en el cursor sin alterar el diseño de la página.
- **Guardado automático inmediato**: Cada cambio en el panel se guarda automáticamente y se aplica al instante en las pestañas abiertas.
- **Ligero y privado**: Sin dependencias externas, solo requiere el permiso `storage` y no realiza llamadas de red.

## Instalación

1. Descarga `scroll-gesture.zip` desde la [última versión](https://github.com/NANMAZINO/scroll-gesture/releases/latest) y descomprímelo (contiene solo los archivos de ejecución de la extensión), o clona este repositorio:
   ```bash
   git clone https://github.com/NANMAZINO/scroll-gesture.git
   ```
2. Abre `chrome://extensions` en Chrome, Edge, Brave u otro navegador Chromium.
3. Activa el **Modo de desarrollador** en la esquina superior derecha.
4. Haz clic en **Cargar descomprimida** y selecciona la carpeta extraída (o la carpeta `scroll-gesture` clonada).

## Gestos predeterminados

Mantén pulsado el botón derecho del ratón, arrastra en la dirección deseada y suelta para ejecutar la acción.

| Gesto | Dirección | Acción predeterminada |
| :---: | --- | --- |
| <kbd>↑</kbd> | Arriba | Ir arriba |
| <kbd>↓</kbd> | Abajo | Ir abajo |
| <kbd>←</kbd> | Izquierda | Atrás |
| <kbd>→</kbd> | Derecha | Adelante |
| <kbd>↑↓</kbd> | Arriba y abajo | Recargar |

> [!TIP]
> - **Cancelar un gesto**: Cambia de dirección una segunda vez (3.ª dirección) o suelta en un patrón sin asignar para cancelar sin ejecutar nada.
> - **Menú contextual nativo**: Un clic derecho corto por debajo de la distancia mínima (`30px` por defecto) abre el menú contextual normal.

## Personalizar gestos

Haz clic en el icono de la extensión y abre la pestaña **Gestos** para asignar acciones a los 10 patrones disponibles:

- **4 direcciones básicas**: <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>
- **6 gestos con giro**: <kbd>↑↓</kbd> <kbd>↓↑</kbd> <kbd>↓→</kbd> <kbd>↓←</kbd> <kbd>↑→</kbd> <kbd>↑←</kbd>

| Categoría | Acciones disponibles |
| --- | --- |
| **Desplazamiento** | Ir arriba, Ir abajo |
| **Navegación** | Atrás, Adelante, Recargar |
| **Pestañas** | Cerrar pestaña, Nueva pestaña, Pestaña anterior, Pestaña siguiente, Duplicar pestaña |
| **Otros** | Desactivado (apagar un patrón concreto) |

Usa **Restablecer** para volver a la asignación inicial. Todos los cambios se guardan automáticamente y se aplican al instante.

## Zoom sin alterar el diseño

Acerca o aleja alrededor del cursor sin romper el diseño adaptable de la página.

| Atajo | Acción |
| --- | --- |
| <kbd>Ctrl</kbd> + <kbd>Rueda arriba / abajo</kbd> | Zoom entre 50% y 300% en pasos de 10% |
| <kbd>Ctrl</kbd> + <kbd>Clic central</kbd> | Restablecer al instante al 100% |
| <kbd>Ctrl</kbd> + <kbd>0</kbd> | Restablecer al instante al 100% |

## Configuración general

Ajusta el comportamiento desde la pestaña **General** del panel:

| Ajuste | Descripción |
| --- | --- |
| **Interruptor principal** | Pausa o reanuda la extensión globalmente desde la cabecera |
| **Idioma** | Detecta automáticamente el idioma del navegador (inglés por defecto si no está soportado) o permite elegir entre inglés, coreano, japonés, chino simplificado, español y alemán |
| **Desactivar en este sitio** | Excluye el dominio actual localmente y permite quitar sitios excluidos individualmente |
| **Distancia mínima** | Ajusta el umbral de reconocimiento entre `10` y `100px` en pasos de `5px` (`30px` por defecto) |
| **Objetivo de desplazamiento** | Desplaza la página completa o el contenedor desplazable más cercano bajo el cursor (incluye Shadow DOM) |
| **Zoom con Ctrl + rueda** | Activa o desactiva el zoom centrado en el cursor sin alterar el diseño |
| **Indicadores visuales** | Activa o desactiva de forma independiente el trazo de arrastre y la insignia central |

## Privacidad y permisos

- **Solo almacenamiento**: Utiliza únicamente el permiso `storage` para guardar las preferencias en `chrome.storage.local`.
- **Sin llamadas de red**: Sin analíticas, telemetría, peticiones externas ni ejecución dinámica de código (`eval` / `new Function`).
- **Alcance HTTP/HTTPS**: Los scripts de contenido solo se ejecutan en páginas `http://*/*` y `https://*/*`.

## Desarrollo y pruebas

Requiere Node.js 18+ (sin paquetes externos):

```bash
node --test tests/*.test.js
```

La suite de pruebas verifica el motor de gestos, la interfaz del panel, los flujos de integración, los invariantes de propiedades y las políticas de seguridad estáticas de MV3.

> [!NOTE]
> - Las extensiones no pueden ejecutarse en páginas internas del navegador (`chrome://`, `edge://`), tiendas de extensiones ni archivos locales `file://`.
> - Arrastrar cruzando un borde de `iframe` puede interrumpir el seguimiento del gesto debido al aislamiento de eventos del navegador.

## Licencia

Distribuido bajo la [Licencia MIT](LICENSE).
