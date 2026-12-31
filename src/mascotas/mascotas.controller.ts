import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards } from '@nestjs/common';
import { MascotasService } from './mascotas.service';
import { CreateMascotaDto } from './dto/create-mascota.dto';
import { UpdateMascotaDto } from './dto/update-mascota.dto';
import { RolesGuard } from 'src/auth/roles.guard';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { Role } from 'src/auth/enums/role.enum';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBearerAuth,
  ApiBody,
} from '@nestjs/swagger';

@ApiTags('Mascotas')
@ApiBearerAuth()
@Controller('mascotas')
export class MascotasController {
  constructor(private readonly mascotasService: MascotasService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO)
  @ApiOperation({ summary: 'Crear una nueva mascota' })
  @ApiResponse({ status: 201, description: 'Mascota creada correctamente' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  @ApiBody({
    description: 'Datos para crear una mascota',
    examples: {
      ejemplo: {
        summary: 'Mascota ejemplo',
        value: {
          nombre: 'Firulais',
          especie: 'Perro',
          raza: 'Labrador',
          sexo: 'Macho',
          fecha_nacimiento: '2018-05-20',
          color: 'Negro',
          peso_actual: 12.5,
          tamano: 'Mediano',
          num_microchip_collar: '950098765432100',
          esterilizado: true,
          id_cliente: { id_cliente: '62f4c7b3d48f7c1b9a9d1234' },
        },
      },
    },
  })
  create(@Body() createMascotaDto: CreateMascotaDto, @CurrentUser() user: any) {
    return this.mascotasService.create(createMascotaDto, user.empresaId);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO, Role.RECEPCIONISTA)
  @ApiOperation({ summary: 'Obtener todas las mascotas' })
  @ApiResponse({ status: 200, description: 'Lista de mascotas' })
  findAll(@CurrentUser() user: any) {
    return this.mascotasService.findAll(user.empresaId);
  }

  @Get(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO, Role.RECEPCIONISTA)
  @ApiOperation({ summary: 'Obtener una mascota por ID' })
  @ApiParam({ name: 'id', description: 'ID de la mascota' })
  @ApiResponse({ status: 200, description: 'Mascota encontrada' })
  @ApiResponse({ status: 404, description: 'Mascota no encontrada' })
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.mascotasService.findOne(id, user.empresaId);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO)
  @ApiOperation({ summary: 'Actualizar una mascota existente' })
  @ApiParam({ name: 'id', description: 'ID de la mascota a actualizar' })
  @ApiResponse({ status: 200, description: 'Mascota actualizada correctamente' })
  @ApiResponse({ status: 404, description: 'Mascota no encontrada' })
  @ApiBody({
    description: 'Datos para actualizar una mascota',
    examples: {
      ejemplo: {
        summary: 'Mascota actualizada',
        value: {
          nombre: 'Firulais',
          especie: 'Perro',
          raza: 'Labrador',
          sexo: 'Macho',
          fecha_nacimiento: '2018-05-20',
          color: 'Negro',
          peso_actual: 13.0,
          tamano: 'Grande',
          num_microchip_collar: '950098765432100',
          esterilizado: true,
          id_cliente: { id_cliente: '62f4c7b3d48f7c1b9a9d1234' },
        },
      },
    },
  })
  update(@Param('id') id: string, @Body() updateMascotaDto: UpdateMascotaDto, @CurrentUser() user: any) {
    return this.mascotasService.update(id, updateMascotaDto, user.empresaId);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.VETERINARIO)
  @ApiOperation({ summary: 'Eliminar una mascota por ID' })
  @ApiParam({ name: 'id', description: 'ID de la mascota a eliminar' })
  @ApiResponse({ status: 200, description: 'Mascota eliminada correctamente' })
  @ApiResponse({ status: 404, description: 'Mascota no encontrada' })
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.mascotasService.remove(id, user.empresaId);
  }

  @Get('owner/:id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Obtener todas las mascotas de un usuario por su ID' })
  @ApiParam({ name: 'id', description: 'ID del usuario (dueño) de las mascotas', example: 'user123xyz' })
  @ApiResponse({
    status: 200,
    description: 'Lista de mascotas del usuario',
    schema: {
      type: 'array',
      items: {
        example: {
          id_mascota: 'mascota123xyz',
          nombre: 'Firulais',
          especie: 'Perro',
          raza: 'Labrador',
          sexo: 'Macho',
          fecha_nacimiento: '2018-05-20',
          color: 'Negro',
          peso_actual: 12.5,
          tamano: 'Mediano',
          num_microchip_collar: '950098765432100',
          esterilizado: true,
          id_cliente: { id_cliente: '62f4c7b3d48f7c1b9a9d1234' },
        },
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Usuario o mascotas no encontradas' })
  findByUser(@Param('id') id: string, @CurrentUser() user: any) {
    return this.mascotasService.findByIdUser(id, user);
  }

  @Get('emailOwner/:email')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Obtener todas las mascotas de un usuario por su Email' })
  @ApiParam({ name: 'email', description: 'Email del usuario (dueño) de las mascotas', example: 'coso123@gmail.com' })
  @ApiResponse({
    status: 200,
    description: 'Lista de mascotas del usuario',
    schema: {
      type: 'array',
      items: {
        example: {
          id_mascota: 'mascota123xyz',
          nombre: 'Firulais',
          especie: 'Perro',
          raza: 'Labrador',
          sexo: 'Macho',
          fecha_nacimiento: '2018-05-20',
          color: 'Negro',
          peso_actual: 12.5,
          tamano: 'Mediano',
          num_microchip_collar: '950098765432100',
          esterilizado: true,
          id_cliente: { id_cliente: '62f4c7b3d48f7c1b9a9d1234' },
        },
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Usuario o mascotas no encontradas' })
  findByUserEmail(@Param('email') email: string, @CurrentUser() user: any) {
    return this.mascotasService.findByUserEmail(email, user);
  }
}
