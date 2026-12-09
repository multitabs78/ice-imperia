<?php
/* =========================================================
   Империя льда — список фотографий галереи
   ---------------------------------------------------------
   Отдаёт сайту перечень файлов из assets/img/gallery/.
   Чтобы добавить фотографию в галерею, достаточно положить
   файл в эту папку — править index.html не нужно.
   ========================================================= */

@ini_set('memory_limit', '256M');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=300');

$dir     = __DIR__ . '/assets/img/gallery';
$web     = 'assets/img/gallery/';
$allowed = ['jpg', 'jpeg', 'png', 'webp'];

$preview_dir       = $dir . '/preview';
$preview_web       = $web . 'preview/';
$preview_max       = 800; // ширина уменьшенной копии
$preview_q         = 78;
$max_new_per_load  = 5;   // сколько новых превью создавать за один запрос (защита от таймаута)

$gd        = function_exists('imagecreatetruecolor') && function_exists('imagecopyresampled');
$gd_webp   = $gd && function_exists('imagewebp');
$has_exif  = function_exists('exif_read_data');

if ($gd && !is_dir($preview_dir)) {
    @mkdir($preview_dir, 0775, true);
}
$can_write = $gd && is_dir($preview_dir) && is_writable($preview_dir);

/**
 * Поворачивает изображение согласно EXIF-метке ориентации (для JPEG)
 */
function fix_exif_orientation($img, $src, $type, $has_exif)
{
    if ($type !== IMAGETYPE_JPEG || !$has_exif || !function_exists('imagerotate')) {
        return $img;
    }

    $exif = @exif_read_data($src);
    if (empty($exif['Orientation'])) {
        return $img;
    }

    switch ((int) $exif['Orientation']) {
        case 3:
            $rotated = @imagerotate($img, 180, 0);
            break;
        case 6:
            $rotated = @imagerotate($img, -90, 0);
            break;
        case 8:
            $rotated = @imagerotate($img, 90, 0);
            break;
        default:
            return $img;
    }

    if ($rotated) {
        imagedestroy($img);
        return $rotated;
    }

    return $img;
}

/**
 * Возвращает имя файла превью (если уже готово или создано сейчас)
 * либо пустую строку, если превью не требуется / не удалось создать.
 */
function preview_for($name, $dir, $preview_dir, $w, $h, $type, $max, $quality, $webp, $has_exif, &$created_count, $max_new)
{
    $src      = $dir . '/' . $name;
    $out_name = $name . ($webp ? '.webp' : '.jpg'); // сохраняем исходное расширение, чтобы не было коллизий
    $out      = $preview_dir . '/' . $out_name;

    // 1. Копия уже есть и не устарела
    if (is_file($out) && filemtime($out) >= filemtime($src)) {
        return $out_name;
    }

    // 2. Исходник и так меньше или равен $max
    if ($w <= $max) {
        return '';
    }

    // 3. Лимит генерации за один HTTP-запрос, чтобы не поймать таймаут
    if ($created_count >= $max_new) {
        return '';
    }

    switch ($type) {
        case IMAGETYPE_JPEG:
            $img = @imagecreatefromjpeg($src);
            break;
        case IMAGETYPE_PNG:
            $img = @imagecreatefrompng($src);
            break;
        case IMAGETYPE_WEBP:
            $img = function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($src) : false;
            break;
        default:
            $img = false;
    }

    if (!$img) {
        return '';
    }

    // Исправляем поворот с телефонов и пересчитываем актуальные габариты
    $img = fix_exif_orientation($img, $src, $type, $has_exif);
    $cur_w = imagesx($img);
    $cur_h = imagesy($img);

    if ($cur_w <= $max) {
        imagedestroy($img);
        return '';
    }

    $nw  = $max;
    $nh  = (int) round($cur_h * $max / $cur_w);
    $dst = imagecreatetruecolor($nw, $nh);

    // Сохраняем прозрачность для PNG и WebP
    imagealphablending($dst, false);
    imagesavealpha($dst, true);
    $transparent = imagecolorallocatealpha($dst, 0, 0, 0, 127);
    imagefilledrectangle($dst, 0, 0, $nw, $nh, $transparent);

    imagecopyresampled($dst, $img, 0, 0, 0, 0, $nw, $nh, $cur_w, $cur_h);

    $ok = $webp ? @imagewebp($dst, $out, $quality) : @imagejpeg($dst, $out, $quality);

    imagedestroy($img);
    imagedestroy($dst);

    if ($ok && is_file($out)) {
        $created_count++;
        return $out_name;
    }

    return '';
}

$alt_default = 'Фотография из жизни школы фигурного катания «Империя льда»';

// Подписи к конкретным файлам, если они заданы
$alts     = [];
$alt_file = $dir . '/alt.json';
if (is_file($alt_file)) {
    $parsed = json_decode((string) file_get_contents($alt_file), true);
    if (is_array($parsed)) {
        $alts = $parsed;
    }
}

$photos          = [];
$valid_previews  = [];
$created_count   = 0;

if (is_dir($dir)) {
    $files = scandir($dir);
    if ($files !== false) {
        sort($files, SORT_NATURAL | SORT_FLAG_CASE);

        foreach ($files as $name) {
            if ($name === '' || $name[0] === '.') {
                continue;
            }

            $src_path = $dir . '/' . $name;
            if (!is_file($src_path)) {
                continue;
            }

            $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
            if (!in_array($ext, $allowed, true)) {
                continue;
            }

            $size = @getimagesize($src_path);
            if (!$size || $size[0] <= 0 || $size[1] <= 0) {
                continue;
            }
            list($w, $h, $type) = $size;

            // Корректируем $w и $h для JSON, если фото снято на телефон с поворотом 90° / 270°
            if ($type === IMAGETYPE_JPEG && $has_exif) {
                $exif = @exif_read_data($src_path);
                if (!empty($exif['Orientation']) && in_array((int) $exif['Orientation'], [5, 6, 7, 8], true)) {
                    list($w, $h) = [$h, $w];
                }
            }

            $entry        = isset($alts[$name]) ? $alts[$name] : null;
            $alt          = $alt_default;
            $focus        = '';
            $focus_mobile = '';

            if (is_string($entry) && $entry !== '') {
                $alt = $entry;
            } elseif (is_array($entry)) {
                if (!empty($entry['alt'])) {
                    $alt = $entry['alt'];
                }
                if (!empty($entry['focus'])) {
                    $focus = $entry['focus'];
                }
                if (!empty($entry['focusMobile'])) {
                    $focus_mobile = $entry['focusMobile'];
                }
                if (!empty($entry['focus_mobile'])) {
                    $focus_mobile = $entry['focus_mobile'];
                }
            }

            $full  = $web . rawurlencode($name);
            $small = '';

            if ($can_write) {
                $made = preview_for(
                    $name,
                    $dir,
                    $preview_dir,
                    $w,
                    $h,
                    $type,
                    $preview_max,
                    $preview_q,
                    $gd_webp,
                    $has_exif,
                    $created_count,
                    $max_new_per_load
                );
                if ($made !== '') {
                    $small = $preview_web . rawurlencode($made);
                    $valid_previews[$made] = true;
                }
            }

            $photo = [
                'src'  => $small !== '' ? $small : $full,
                'full' => $full,
                'alt'  => $alt,
                'w'    => $w,
                'h'    => $h,
            ];

            if ($focus !== '') {
                $photo['focus'] = $focus;
            }
            if ($focus_mobile !== '') {
                $photo['focusMobile'] = $focus_mobile;
            }

            $photos[] = $photo;
        }

        // Удаляем из preview/ файлы, чьи оригиналы были удалены из gallery/
        // (выполняем только если не сработал лимит генерации, чтобы не стереть недосозданные превью)
        if ($can_write && $created_count < $max_new_per_load) {
            $preview_files = scandir($preview_dir);
            if ($preview_files !== false) {
                foreach ($preview_files as $p_name) {
                    if ($p_name === '' || $p_name[0] === '.') {
                        continue;
                    }
                    if (!isset($valid_previews[$p_name])) {
                        @unlink($preview_dir . '/' . $p_name);
                    }
                }
            }
        }
    }
}

echo json_encode($photos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);