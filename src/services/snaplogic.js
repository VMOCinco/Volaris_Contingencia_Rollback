import { SNAPLOGIC_CONFIG } from '../config/constants';

export async function getSnapLogicToken() {
    console.log('🔑 Iniciando obtención de token...');
    
    try {
        const { url, bearerToken, credentials } = SNAPLOGIC_CONFIG.tokenEndpoint;
        
        // Preparar payload
        const requestPayload = {
            user: credentials.user,
            pass: credentials.pass
        };
        
        console.log('📤 Request payload:', requestPayload);
        
        // Convertir a base64
        const base64Body = Buffer.from(JSON.stringify(requestPayload)).toString('base64');
        console.log('📦 Body convertido a base64');
        
        console.log('🌐 POST a:', url);
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${bearerToken}`,
                'Content-Type': 'application/json'
            },
            body: base64Body
        });
        
        console.log('📡 Response status:', response.status);
        
        const rawText = await response.text();
        console.log('📥 Response recibido (primeros 100 chars):', rawText.substring(0, 100));
        
        if (!response.ok) {
            // Intentar decodificar el error
            const decodedError = decodeBase64Response(rawText);
            console.error('❌ Error response decodificado:', decodedError);
            throw new Error(`HTTP Error ${response.status}: ${decodedError}`);
        }
        
        const data = JSON.parse(rawText);
        console.log('📋 Response parseado, keys:', Object.keys(data));
        
        // Decodificar base64 de la respuesta
        const base64Payload = data.data || data;
        console.log('🔓 Decodificando base64 response...');
        const decodedJson = Buffer.from(base64Payload, 'base64').toString('utf8');
        console.log('🔓 Response decodificado:', decodedJson);
        
        const decodedData = JSON.parse(decodedJson);
        
        // Extraer token (puede venir como array o objeto)
        let tokenData = Array.isArray(decodedData) ? decodedData[0] : decodedData;
        const token = tokenData.token;
        const expiresIn = tokenData.expiresIn || 3600;
        
        if (!token) {
            throw new Error('Token no encontrado en la respuesta');
        }
        
        console.log('🎉 Token obtenido exitosamente!');
        console.log('⏱️  Expira en:', expiresIn, 'segundos');
        console.log('🔑 Token (primeros 50 chars):', token.substring(0, 50) + '...');
        
        return token;
        
    } catch (error) {
        console.error('❌ Error obteniendo token:', error.message);
        console.error('Stack:', error.stack);
        throw error;
    }
}


export async function processRoleChanges(changeRequests, authToken) {
    console.log('📤 Iniciando envío de cambios de rol a SnapLogic...');
    console.log(`Total de requests a enviar: ${changeRequests.length}`);
    
    try {
        const { url, bearerToken } = SNAPLOGIC_CONFIG.processEndpoint;
        
        // Construir payload
        const payload = {
            authentication: {
                token: authToken
            },
            changeRequests: changeRequests
        };
        
        console.log('🔨 Payload construido');
        console.log('Muestra del payload:', {
            hasAuthentication: !!payload.authentication,
            hasToken: !!payload.authentication.token,
            requestCount: payload.changeRequests.length,
            sampleRequest: payload.changeRequests[0]
        });
        
        // Convertir payload a base64
        const base64Body = Buffer.from(JSON.stringify(payload)).toString('base64');
        console.log('📦 Payload convertido a base64');
        console.log('Base64 body (primeros 100 chars):', base64Body.substring(0, 100) + '...');
        
        console.log('🌐 POST a:', url);
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${bearerToken}`,
                'Content-Type': 'application/json'
            },
            body: base64Body
        });
        
        console.log('📡 Response status:', response.status);
        console.log('📡 Response ok:', response.ok);
        
        const rawText = await response.text();
        console.log('📥 Response recibido (primeros 200 chars):', rawText.substring(0, 200));
        
        if (!response.ok) {
            // Decodificar el error que viene en base64
            const decodedError = decodeBase64Response(rawText);
            console.error('❌ Error response decodificado:', decodedError);
            throw new Error(`HTTP Error ${response.status}: ${decodedError}`);
        }
        
        const data = JSON.parse(rawText);
        console.log('📋 Response parseado, keys:', Object.keys(data));
        
        // Decodificar base64 de la respuesta
        const base64Response = data.data || data;
        console.log('🔓 Decodificando base64 response...');
        const decodedJson = Buffer.from(base64Response, 'base64').toString('utf8');
        console.log('🔓 Response decodificado:', decodedJson);
        
        const decodedResult = JSON.parse(decodedJson);
        
        console.log('✅ Cambios de rol procesados exitosamente!');
        console.log('Resultado:', decodedResult);
        
        return decodedResult;
        
    } catch (error) {
        console.error('❌ Error procesando cambios de rol:', error.message);
        console.error('Stack:', error.stack);
        throw error;
    }
}

/**
 * Función auxiliar para decodificar respuestas en base64 (incluyendo errores)
 */
function decodeBase64Response(rawText) {
    try {
        // Intentar parsear como JSON primero
        const data = JSON.parse(rawText);
        
        // Si tiene propiedad 'data', es base64
        if (data.data) {
            const decodedJson = Buffer.from(data.data, 'base64').toString('utf8');
            console.log('🔓 Respuesta decodificada:', decodedJson);
            
            // Intentar parsear el JSON decodificado
            try {
                const decodedData = JSON.parse(decodedJson);
                
                // Si es un error con estructura conocida
                if (decodedData.error && decodedData.error.message) {
                    return decodedData.error.message;
                }
                
                // Retornar el objeto completo formateado
                return JSON.stringify(decodedData, null, 2);
            } catch (e) {
                // Si no se puede parsear, retornar como string
                return decodedJson;
            }
        }
        
        // Si no tiene 'data', retornar como está
        return JSON.stringify(data, null, 2);
        
    } catch (parseError) {
        // Si no se puede parsear, retornar el raw text
        console.error('Error parseando respuesta:', parseError.message);
        return rawText;
    }
}
