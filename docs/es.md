# La Marzocco

Controle sus cafeteras La Marzocco desde Gladys: encendido, espera, temperatura de caldera y temporizador de calentamiento. Las máquinas se alcanzan a través de la nube de La Marzocco (la de la app La Marzocco Home), por lo que deben estar en línea.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **La Marzocco** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** e introduzca el correo y la contraseña de su cuenta de La Marzocco Home. La contraseña solo se envía a la nube de La Marzocco y nunca se escribe en los registros. **Probar la conexión** comprueba la cuenta. El intervalo de actualización (mínimo un minuto) fija la frecuencia de lectura de las máquinas.

## Uso

Cada máquina de la cuenta aparece en la pestaña de descubrimiento de Gladys. Al añadirla obtiene:

- **Power**: interruptor encendido / espera;
- **Coffee boiler target** (y **Steam boiler target** en las máquinas que lo permiten): temperatura objetivo en °C, dentro del rango que acepta la máquina;
- **Ready in**: minutos hasta que la caldera de café esté lista (el temporizador).

### Escenas y paneles

- Disparadores: **Máquina encendida o en espera** y **Máquina lista** (la caldera de café alcanzó su temperatura).
- Acciones: **Encender una máquina o ponerla en espera** y **Ajustar la temperatura de una caldera**.
- Widget **Cafetera**: estado, temperaturas de caldera, temporizador y un botón de encendido/espera.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-la-marzocco/issues).
