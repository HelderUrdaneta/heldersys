<?php
$s = file_get_contents(__DIR__ . '/../index.php');
if ($s === false) { echo "ERROR: can't read file\n"; exit(1); }
preg_match_all('/id="([^"]+)"/', $s, $m);
$counts = array_count_values($m[1]);
$dups = array_filter($counts, function($v){ return $v > 1; });
if (empty($dups)) {
    echo "NO_DUPLICATE_IDS\n";
    exit(0);
}
foreach ($dups as $id => $count) {
    echo $count . " " . $id . "\n";
}
