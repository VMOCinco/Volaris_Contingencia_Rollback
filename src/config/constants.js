export const SNAPLOGIC_CONFIG = {
    tokenEndpoint: {
        url: 'https://elastic.snaplogic.com/api/1/rest/slsched/feed/VolarisDev/Desarrollo/Juan%20Pablo%20Prada/TIJ_Navitaire_Agent_Role_Change_GetTokenINCO_TriggeredTask',
        bearerToken: 'IQXsAargdsi1g0Z8KJtxwaxyjJySOfHQ',
        credentials: {
            user: 'inc@$Us3r',
            pass: 'Int3r@meric4n@'
        }
    },
    
    processEndpoint: {
        url: 'https://elastic.snaplogic.com/api/1/rest/slsched/feed/VolarisDev/Desarrollo/Juan%20Pablo%20Prada/TIJ_Navitaire_Agent_Role_Change_TriggeredTask',
        bearerToken: 'Wll53Hl47TYSuNgtVLrRjH9c7aPxJm2e'
    }
};

export const EXCEL_CONFIG = {
    // Columnas requeridas
    columns: {
        userId: 'USER ID',
        lastName: 'LAST NAME',
        firstName: 'FIRST NAME',
        middleName: 'MIDDLE NAME',     
        rolActual: 'ROL NUEVO',         
        rolNuevo: 'ROL ACTUAL',           
        domain: 'DOMAIN',                
        area: 'AREA (DEPARTM)',
        stn: 'STN'
    },
    
    // Columnas obligatorias (sin MIDDLE NAME y DOMAIN)
    requiredColumns: [
        'USER ID',
        'LAST NAME',
        'FIRST NAME',
        'ROL ACTUAL',
        'ROL NUEVO',
        'AREA (DEPARTM)',
        'STN'
    ]
};