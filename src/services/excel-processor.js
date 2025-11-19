import * as XLSX from 'xlsx';
import { EXCEL_CONFIG } from '../config/constants';

/**
 * Procesa el archivo Excel y extrae los datos de cambio de rol
 */
export function processExcelFile(buffer) {
    console.log('📊 Iniciando procesamiento de Excel');
    
    try {
        const workbook = XLSX.read(buffer, { type: 'buffer' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        
        console.log(`📄 Procesando hoja: ${sheetName}`);
        
        // Convertir a JSON
        const rawData = XLSX.utils.sheet_to_json(worksheet);
        
        if (rawData.length === 0) {
            throw new Error('El archivo Excel está vacío');
        }
        
        console.log(`📝 Filas encontradas: ${rawData.length}`);
        
        // Normalizar las columnas (quitar espacios extras)
        const normalizedData = normalizeColumns(rawData);
        
        console.log('✅ Columnas normalizadas');
        
        // Validar columnas (solo las obligatorias)
        validateColumns(normalizedData[0]);
        
        // Transformar datos al formato requerido
        const changeRequests = normalizedData.map((row, index) => {
            const rowNum = index + 2;
            
            try {
                const firstName = String(row[EXCEL_CONFIG.columns.firstName] || '').trim();
                const middleName = String(row[EXCEL_CONFIG.columns.middleName] || '').trim();
                
                // Construir nombres: FIRST NAME + MIDDLE NAME (si existe)
                const nombres = middleName 
                    ? `${firstName} ${middleName}` 
                    : firstName;
                
                // Normalizar agentId
                const rawAgentId = String(row[EXCEL_CONFIG.columns.userId] || '').trim();
                const normalizedAgentId = normalizeAgentId(rawAgentId);
                
                // Log para debug
                if (rawAgentId !== normalizedAgentId) {
                    console.log(`🔄 AgentId normalizado: "${rawAgentId}" → "${normalizedAgentId}"`);
                }
                
                return {
                    agentId: normalizedAgentId,
                    apellidos: String(row[EXCEL_CONFIG.columns.lastName] || '').trim(),
                    nombres: nombres,
                    rolAnterior: String(row[EXCEL_CONFIG.columns.rolActual] || '').trim(),
                    rolNuevo: String(row[EXCEL_CONFIG.columns.rolNuevo] || '').trim(),
                    area: String(row[EXCEL_CONFIG.columns.area] || '').trim(),
                    estacion: String(row[EXCEL_CONFIG.columns.stn] || '').trim()
                };
            } catch (rowError) {
                console.error(`❌ Error en fila ${rowNum}:`, rowError.message);
                throw new Error(`Error procesando fila ${rowNum}: ${rowError.message}`);
            }
        });
        
        // Validar datos (solo campos obligatorios)
        validateChangeRequests(changeRequests);
        
        console.log(`✅ ${changeRequests.length} registros procesados correctamente`);
        
        return changeRequests;
        
    } catch (error) {
        console.error('❌ Error procesando Excel:', error.message);
        throw error;
    }
}

/**
 * Normaliza el Agent ID al formato correcto
 * Ejemplos:
 * - "v4567" → "V4567"
 * - "v56rd" → "V56RD"
 * - " V1234 " → "V1234"
 * - "e8391" → "E8391"
 */
function normalizeAgentId(agentId) {
    if (!agentId) return '';
    
    // Eliminar espacios y convertir a mayúsculas
    return agentId.trim().toUpperCase();
}

/**
 * Normaliza los nombres de las columnas eliminando espacios extras
 */
function normalizeColumns(data) {
    if (data.length === 0) return data;
    
    const firstRow = data[0];
    const columnMapping = {};
    
    // Crear mapeo: columna normalizada -> columna original
    Object.keys(firstRow).forEach(originalColumn => {
        const normalizedColumn = originalColumn.trim();
        columnMapping[originalColumn] = normalizedColumn;
    });
    
    console.log('📋 Mapeo de columnas:');
    Object.entries(columnMapping).forEach(([original, normalized]) => {
        if (original !== normalized) {
            console.log(`  "${original}" -> "${normalized}"`);
        }
    });
    
    // Transformar todos los datos con columnas normalizadas
    return data.map(row => {
        const normalizedRow = {};
        Object.entries(row).forEach(([key, value]) => {
            const normalizedKey = key.trim();
            normalizedRow[normalizedKey] = value;
        });
        return normalizedRow;
    });
}

/**
 * Valida que todas las columnas REQUERIDAS existan
 * MIDDLE NAME y DOMAIN son opcionales
 */
function validateColumns(firstRow) {
    const presentColumns = Object.keys(firstRow);
    const requiredColumns = EXCEL_CONFIG.requiredColumns.map(col => col.trim());
    
    console.log('🔍 Validando columnas requeridas...');
    console.log('Columnas obligatorias:', requiredColumns);
    console.log('Columnas encontradas:', presentColumns);
    
    const missingColumns = requiredColumns.filter(
        requiredCol => !presentColumns.some(presentCol => 
            presentCol.trim().toLowerCase() === requiredCol.trim().toLowerCase()
        )
    );
    
    if (missingColumns.length > 0) {
        throw new Error(
            `Faltan columnas requeridas en el Excel:\n` +
            `- ${missingColumns.join('\n- ')}\n\n` +
            `Columnas encontradas: ${presentColumns.join(', ')}\n\n` +
            `Nota: MIDDLE NAME y DOMAIN son opcionales`
        );
    }
    
    console.log('✅ Todas las columnas requeridas están presentes');
}

/**
 * Valida los datos de cada request
 * Solo valida campos obligatorios
 */
function validateChangeRequests(requests) {
    const errors = [];
    
    requests.forEach((req, index) => {
        const rowNum = index + 2;
        
        // Validar solo campos obligatorios
        if (!req.agentId) {
            errors.push(`Fila ${rowNum}: USER ID es requerido`);
        }
        if (!req.apellidos) {
            errors.push(`Fila ${rowNum}: LAST NAME es requerido`);
        }
        if (!req.nombres || !req.nombres.trim()) {
            errors.push(`Fila ${rowNum}: FIRST NAME es requerido`);
        }
        if (!req.rolAnterior) {
            errors.push(`Fila ${rowNum}: ROL ACTUAL es requerido`);
        }
        if (!req.rolNuevo) {
            errors.push(`Fila ${rowNum}: ROL NUEVO es requerido`);
        }
        if (!req.area) {
            errors.push(`Fila ${rowNum}: AREA es requerido`);
        }
        if (!req.estacion) {
            errors.push(`Fila ${rowNum}: STN es requerido`);
        }
    });
    
    if (errors.length > 0) {
        throw new Error(`Errores de validación:\n${errors.join('\n')}`);
    }
    
    console.log('✅ Todos los datos obligatorios son válidos');
}