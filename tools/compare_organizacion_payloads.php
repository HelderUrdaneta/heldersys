<?php
// CLI: php tools/compare_organizacion_payloads.php <organizacion_id> [--tabla=firmantes|logos|both]
require_once __DIR__ . '/../api/core/Config.php';
require_once __DIR__ . '/../api/core/Database.php';
App\Core\Config::cargar(__DIR__ . '/../api/config/config.php');

function usage()
{
    echo "Usage: php tools/compare_organizacion_payloads.php <organizacion_id> [--tabla=firmantes|logos|both]\n";
    exit(1);
}

$argv_copy = $GLOBALS['argv'];
array_shift($argv_copy); // script

if (count($argv_copy) < 1) usage();
$organizacion_id = intval($argv_copy[0]);
$tablaFlag = 'both';
foreach ($argv_copy as $a) {
    if (strpos($a, '--tabla=') === 0) {
        $tablaFlag = substr($a, strlen('--tabla='));
    }
}

$db = new App\Core\Database();

function fetch_last_bitacora($tabla, $registro_id)
{
    $sql = "SELECT * FROM bitacora WHERE tabla = :tabla AND registro_id = :rid ORDER BY id DESC LIMIT 1";
    return App\Core\Database::consultar($sql, ['tabla' => $tabla, 'rid' => $registro_id]);
}

function fetch_firmantes_db($organizacion_id)
{
    $sql = "SELECT id, persona_id, cargo, telefono, orden FROM organizacion_firmantes WHERE organizacion_id = :id ORDER BY orden, id";
    return App\Core\Database::consultar($sql, ['id' => $organizacion_id]);
}

function fetch_logos_db($organizacion_id)
{
    $sql = "SELECT id, tipo, ruta FROM organizacion_logos WHERE organizacion_id = :id ORDER BY tipo, id";
    return App\Core\Database::consultar($sql, ['id' => $organizacion_id]);
}

function pretty_print($label, $data)
{
    echo "\n=== $label ===\n";
    if (empty($data)) { echo "(empty)\n"; return; }
    if (is_string($data)) { echo $data . "\n"; return; }
    // array
    foreach ($data as $i => $row) {
        if (is_array($row)) {
            echo sprintf("[%d] %s\n", $i, json_encode($row, JSON_UNESCAPED_UNICODE));
        } else {
            echo sprintf("[%d] %s\n", $i, $row);
        }
    }
}

// perform checks
if ($tablaFlag === 'both' || $tablaFlag === 'firmantes') {
    echo "\nChecking firmantes for organizacion_id={$organizacion_id}\n";
    $bit = fetch_last_bitacora('organizacion_firmantes', $organizacion_id);
    $bit_entry = $bit[0] ?? null;
    $payload = null;
    if ($bit_entry) {
        $payload_raw = $bit_entry['datos'] ?? $bit_entry['data'] ?? null;
        $payload = $payload_raw;
        // try to decode if JSON
        $decoded = json_decode($payload_raw, true);
        if (json_last_error() === JSON_ERROR_NONE) $payload = $decoded;
    }

    $firmantes_db = fetch_firmantes_db($organizacion_id);

    pretty_print('Last bitacora entry (organizacion_firmantes)', $bit_entry ? [$bit_entry['id'], $bit_entry['fecha'] ?? $bit_entry['created_at'] ?? '', $bit_entry['usuario'] ?? '', $bit_entry['datos'] ?? $bit_entry['data'] ?? ''] : []);
    pretty_print('Payload parsed', $payload ?? '(no payload)');
    pretty_print('DB rows - organizacion_firmantes', $firmantes_db);

    // Simple comparison summary
    $payload_count = is_array($payload) ? count($payload) : (empty($payload) ? 0 : 1);
    $db_count = count($firmantes_db ?: []);
    echo "\nSummary: payload_count={$payload_count} db_count={$db_count}\n";

    if (is_array($payload)) {
        // compare by persona_id and cargo
        $mismatches = [];
        foreach ($payload as $i => $p) {
            $found = false;
            foreach ($firmantes_db as $r) {
                if (isset($p['persona_id']) && $p['persona_id'] == $r['persona_id']) { $found = true; break; }
                // fallback compare by documento or cargo
                if (isset($p['documento']) && isset($r['persona_id']) && $p['documento'] && $p['documento'] == $r['persona_id']) { $found = true; break; }
            }
            if (!$found) $mismatches[] = ['index' => $i, 'item' => $p];
        }
        if ($mismatches) {
            echo "Mismatched payload items not found in DB (by persona_id):\n";
            pretty_print('mismatches', $mismatches);
        } else {
            echo "All payload items appear present in DB (by persona_id check).\n";
        }
    }
}

if ($tablaFlag === 'both' || $tablaFlag === 'logos') {
    echo "\nChecking logos for organizacion_id={$organizacion_id}\n";
    $bit = fetch_last_bitacora('organizacion_logos', $organizacion_id);
    $bit_entry = $bit[0] ?? null;
    $payload = null;
    if ($bit_entry) {
        $payload_raw = $bit_entry['datos'] ?? $bit_entry['data'] ?? null;
        $payload = $payload_raw;
        $decoded = json_decode($payload_raw, true);
        if (json_last_error() === JSON_ERROR_NONE) $payload = $decoded;
    }

    $logos_db = fetch_logos_db($organizacion_id);

    pretty_print('Last bitacora entry (organizacion_logos)', $bit_entry ? [$bit_entry['id'], $bit_entry['fecha'] ?? $bit_entry['created_at'] ?? '', $bit_entry['usuario'] ?? '', $bit_entry['datos'] ?? $bit_entry['data'] ?? ''] : []);
    pretty_print('Payload parsed', $payload ?? '(no payload)');
    pretty_print('DB rows - organizacion_logos', $logos_db);

    $payload_count = is_array($payload) ? count($payload) : (empty($payload) ? 0 : 1);
    $db_count = count($logos_db ?: []);
    echo "\nSummary: payload_count={$payload_count} db_count={$db_count}\n";

    if (is_array($payload)) {
        $missing = [];
        foreach ($payload as $i => $p) {
            $found = false;
            foreach ($logos_db as $r) {
                if ((isset($p['ruta']) && $p['ruta'] && $p['ruta'] === $r['ruta']) || (isset($p['tipo']) && $p['tipo'] === $r['tipo'])) { $found = true; break; }
            }
            if (!$found) $missing[] = ['index' => $i, 'item' => $p];
        }
        if ($missing) {
            echo "Missing logo items not found in DB:\n";
            pretty_print('missing', $missing);
        } else {
            echo "All payload logo items appear present in DB (by ruta/tipo check).\n";
        }
    }
}

echo "\nDone.\n";
